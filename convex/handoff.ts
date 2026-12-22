import { v } from "convex/values";
import { decision } from "./conversation";
import type { Doc } from "./_generated/dataModel";

export const brief = v.object({
  who: v.string(),
  connection: v.string(),
  cares: v.string(),
  opener: v.string(),
});

// TOPIC: Private threads (privacy, hide from Sales, who can see what)
// WHY: One rule in one place, so a new screen can't forget it. Unsent intros and disconnected
// accounts stay hidden too.
// The only rule for what Sales can see. The inbox, #sales posts, handoff
// summaries and Sales actions all go through it.
export const shared = (r: Doc<"referrals">, s?: Doc<"sessions"> | null) =>
  !!s?.connected && !r.private && r.revision > 0;

export function stage(r: Doc<"referrals">, history: Doc<"messages">[]) {
  if (r.won) return "Won";
  if (r.blocked) return "Closed";
  if (r.booked) return "Booked";
  return history.some((m) => m.incoming) ? "Replied" : "Intro sent";
}

const day = 86400000;
const weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday"];
const timing = new RegExp(
  `\\b(?:today|tomorrow|next week|morning|afternoon|${weekdays.join("|")})\\b`,
);
const unwanted =
  /\b(?:not|no|never|can't|cannot|won't|don't|doesn't|isn't|busy|away|every|each)\b/;
// UTC hours, best first. All of them fall between 9:00 and 17:00 in London,
// where Sam works, in winter and summer.
const hours = [14.5, 10, 15, 13, 9.5, 14, 10.5, 13.5, 9];

// Openings in Sam's simulated calendar that fit the last time the prospect asked
// for. Messages come newest first. The list never ends, so a full week moves on
// to the next one.
export function* openings(
  booked: number,
  messages: Pick<
    Doc<"messages">,
    "incoming" | "body" | "at" | "_creationTime"
  >[],
) {
  let asked = "",
    said = booked;
  for (const { incoming, body, at, _creationTime } of messages) {
    if (!incoming) continue;
    const text = body
      .toLowerCase()
      .replaceAll("’", "'")
      .split(/[.!?,;]|\bbut\b/)
      .filter((clause) => timing.test(clause) && !unwanted.test(clause))
      .join(". ");
    if (!text) continue;
    asked = text;
    said = at ?? _creationTime;
    break;
  }
  const has = (word: string) => new RegExp(`\\b${word}\\b`).test(asked);
  const today = Math.floor(said / day),
    named = weekdays.filter(has);
  const wait = has("today")
    ? 0
    : has("next week")
      ? 8 - (new Date(said).getUTCDay() || 7)
      : 1;
  const earliest = Math.floor(booked / day) + (has("today") ? 0 : 1);
  for (let date = Math.max(today + wait, earliest); ; date++) {
    const at = new Date(date * day);
    const weekday = weekdays[at.getUTCDay() - 1];
    if (!weekday || (named.length && !named.includes(weekday))) continue;
    // Christmas, Boxing Day and New Year's Day.
    if (/-(?:12-2[56]|01-01)T/.test(at.toISOString())) continue;
    for (const hour of hours) {
      if (has("morning") !== has("afternoon") && has("morning") !== hour < 12)
        continue;
      const start = date * day + hour * 3600000;
      if (start >= booked + 3600000) yield start;
    }
  }
}

const concerns = {
  template: ["using their own template", "you want to keep your own template"],
  sample: ["seeing a made-up example first", "you’d like an example first"],
  privacy: [
    "keeping confidential details out",
    "you need to keep confidential details out",
  ],
  pricing: ["what it costs", "you asked what it costs"],
};
type Concern = keyof typeof concerns;

// Used until the model answers, and whenever it can't. Only restates known facts.
export function template(r: Doc<"referrals">, history: Doc<"messages">[]) {
  const p = r.profile,
    { overview, task } = p.facts ?? {};
  const raised = new Set<Concern>();
  let quote = "";
  for (const { incoming, body, intent } of history) {
    if (!incoming) continue;
    const { topic, secure, price, closed } = decision(body, false, "", intent);
    if (closed) continue;
    const found = [topic, secure && "privacy", price && "pricing"].filter(
      (t): t is Concern => !!t && Object.hasOwn(concerns, t),
    );
    for (const t of found) raised.add(t);
    quote = body;
  }
  const [first] = raised;
  const cares = [...raised].map((t) => concerns[t][0]).join(", and ");
  return {
    who: `${overview?.replaceAll(" · ", ", ") ?? `${p.role} at ${p.company}`}.${task ? ` The team puts together ${task}.` : ""}`,
    connection:
      (p.workedTogether
        ? `Worked with ${p.employee}${p.shared ? ` (“${p.shared}”)` : ""}.`
        : `Connected to ${p.employee} on LinkedIn.`) +
      (p.lastContactDays != null
        ? ` Last in touch ${p.lastContactDays} days before the intro.`
        : ""),
    cares:
      (cares && `${cares[0].toUpperCase() + cares.slice(1)}. `) +
      (quote && `“${quote}”`),
    opener: `Hi ${p.name.split(" ")[0]}, I’m Sam. ${p.employee} ${first ? `told me ${concerns[first][1]}` : "put us in touch"}. Shall we start with ${task ? `your ${task}` : "how your team works today"}?`,
  };
}
