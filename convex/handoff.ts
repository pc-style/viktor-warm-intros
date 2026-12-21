import { v } from "convex/values";
import { decision } from "./conversation";
import type { Doc } from "./_generated/dataModel";

export const brief = v.object({
  who: v.string(),
  connection: v.string(),
  cares: v.string(),
  opener: v.string(),
});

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
  for (const { incoming, body } of history) {
    if (!incoming) continue;
    const { topic, secure, price, closed } = decision(body);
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
