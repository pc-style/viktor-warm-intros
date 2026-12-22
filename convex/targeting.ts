import type { Connection } from "./provider";
import { icp, type ICP } from "./icp";
import { opening } from "./voice";
export { calendar, replies } from "./conversation";
export const companies: Record<string, NonNullable<Connection["facts"]>> = {
  Northline: {
    overview: "Paid media agency · 18 employees · London",
    industry: "Advertising services",
    headcount: 18,
    task: "weekly client reports",
    example: "draft one from the campaign numbers",
    sample:
      "“Spend held at $500. Signups rose from 20 to 25, so cost per signup fell from $25 to $20. Next week I’d test the new headline on a second audience.”",
  },
  Fieldwork: {
    overview: "Customer research studio · 32 employees · Berlin",
    industry: "Market research",
    headcount: 32,
    task: "research briefs",
    example: "group interview quotes by theme",
    sample:
      "“Onboarding: 3 of 5 interviewees missed the invite button. One found it right away on mobile. Compare the two layouts before moving it.”",
  },
  Waypoint: {
    overview: "Recruiting firm · 12 employees · Toronto",
    industry: "Staffing and recruiting",
    headcount: 12,
    task: "candidate shortlists",
    example: "draft a shortlist from interview notes",
    sample:
      "“Candidate A: led a team of four and shipped two migrations. Follow up on incident response before the client interview.”",
  },
  Sparrow: {
    overview: "Newsletter sponsorships · 24 employees · Austin",
    industry: "Newsletter publishing",
    headcount: 24,
    task: "sponsorship proposals",
    example: "draft a proposal from your rate card and past campaigns",
    sample:
      "“Try one placement in the Tuesday issue. The last two spots reached 8,000 readers each. Compare clicks before committing to a full month.”",
  },
  Metric: { exclude: "Existing customer" },
  Twin: { exclude: "Competitor" },
};
type Factor = { label: string; points: number; max: number; detail: string };
const ago = (days: number) =>
  days < 1 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
const span = (months: number) =>
  months >= 24
    ? `${Math.floor(months / 12)} years`
    : months === 1
      ? "1 month"
      : `${months} months`;
const worked = (p: Connection) =>
  p.workedTogether
    ? `Worked together${p.overlapMonths ? ` for ${span(p.overlapMonths)}` : ""}.`
    : "";
const contact = (p: Connection) =>
  p.lastContactDays == null ? "" : `Last in touch ${ago(p.lastContactDays)}.`;

// TOPIC: Scoring (ranking, points, warm connection, priority, why this person)
// WHY: Connection is worth 50, fit 30 and timing 20, because a warm intro depends most on
// knowing the person. Plain rules, no AI, so every score can be explained.
// Also decides which teammate sends: the closer connection, however well the prospect fits.
export function tie(p: Connection): Factor {
  const months = p.workedTogether ? (p.overlapMonths ?? 0) : 0;
  const days = p.lastContactDays ?? Infinity;
  return {
    label: "Connection",
    points:
      (p.workedTogether ? 30 : 0) +
      (months >= 24 ? 10 : months >= 12 ? 7 : months >= 6 ? 4 : 0) +
      (days <= 30 ? 10 : days <= 90 ? 6 : days <= 365 ? 3 : 0),
    max: 50,
    detail: `${worked(p) || "Never worked together."} ${contact(p) || "No contact on record."}`,
  };
}

// The current title only: "Founder, ex-Google" is a founder, "Former CEO" is nobody yet.
const title = (role: string) =>
  role
    .toLowerCase()
    .replace(/^(vp|vice president|head|director),/, "$1")
    .split(/[,|;@]| at |\b(?:ex-|former\b)/)[0]
    .replace(/[^a-z]+/g, " ")
    .trim();
function seniority(role: string, target: ICP) {
  const current = title(role);
  if (
    /\b(student|intern|assistant|associate|former|ex|advisor|adviser|office of|chief of staff)\b/.test(
      current,
    )
  )
    return null;
  const bare = (s: string) => title(s).replace(/^co |\bof /g, "") + " ";
  const has = (list: string[]) =>
    list.some((r) => bare(role).startsWith(bare(r)));
  return has(target.deciders) ? "decider" : has(target.leads) ? "lead" : null;
}
// The model's reading of the title wins. The rules above only cover for it when AI is off
// or didn't answer.
export function levelOf(p: Connection, target: ICP): Connection["level"] {
  return (
    p.level ??
    (/\b(student|undergraduate|(phd|mba) candidate)\b/.test(title(p.role))
      ? "student"
      : (seniority(p.role, target) ?? "other"))
  );
}
function fit(p: Connection, target: ICP): Factor {
  const level = levelOf(p, target);
  const role = level === "decider" || level === "lead" ? level : null;
  const { headcount, industry } = p.facts ?? {};
  const { min, max } = target.headcount;
  const sized = headcount != null && headcount >= min && headcount <= max;
  const listed =
    !!industry &&
    target.industries.some((i) => i.toLowerCase() === industry.toLowerCase());
  return {
    label: "Fit",
    points:
      (role === "decider" ? 12 : role === "lead" ? 8 : 0) +
      (sized ? 9 : 0) +
      (listed ? 9 : 0),
    max: 30,
    detail: [
      role ? p.role : `${p.role} (not a role we look for)`,
      headcount == null
        ? "team size unknown"
        : `${headcount.toLocaleString("en-US")} people${sized ? "" : ` (we look for ${min}–${max})`}`,
      !industry
        ? "industry unknown"
        : listed
          ? industry
          : `${industry} (not an industry we look for)`,
    ].join(" · "),
  };
}

// A post about the problem says the most. Any signal counts half after 30 days, not at all after 90.
const signals = {
  post: { points: 20, verb: "Posted" },
  job: { points: 16, verb: "Started" },
  hiring: { points: 12, verb: "Listed" },
};
function timing(p: Connection): Factor {
  const factor = { label: "Timing", points: 0, max: 20 };
  if (!p.signal)
    return { ...factor, detail: "No recent post, new job or hiring." };
  if (!p.signalKind || p.signalDays == null)
    return { ...factor, detail: `${p.signal} No date, so it doesn’t count.` };
  const { points, verb } = signals[p.signalKind];
  const days = p.signalDays;
  return {
    ...factor,
    points: days <= 30 ? points : days <= 90 ? points / 2 : 0,
    detail: `${p.signal} ${verb} ${ago(days)}${days > 90 ? ", too old to count" : ""}.`,
  };
}
const factors = (p: Connection, target: ICP) => [
  tie(p),
  fit(p, target),
  timing(p),
];
export const priority = (p: Connection, target = icp) =>
  factors(p, target).reduce((sum, f) => sum + f.points, 0);

function exclusion(p: Connection, blocked: string) {
  const name = p.name.split(" ")[0];
  switch (blocked) {
    case "Opted out":
      return `${name} opted out`;
    case "Already contacted by a teammate":
      return `A teammate already wrote to ${name}`;
    case "Existing customer":
      return `${p.company} is already a customer`;
    case "Competitor":
      return `${p.company} competes with us`;
    case "Student":
      return `${name} is still a student`;
    case "Outside target role":
      return `${p.role} isn’t a role we look for`;
    case "Hold · unverified company":
      return `I couldn’t verify ${name}’s company`;
    case "Skipped":
      return `You skipped ${name}`;
    default:
      return blocked;
  }
}
export const explain = (p: Connection, blocked: string | null) => ({
  score: priority(p),
  factors: factors(p, icp),
  excluded: blocked && exclusion(p, blocked),
});

// TOPIC: Who gets messaged and who is skipped (exclude, filter, opt-out, competitor, student)
// WHY: Exclusions run before scoring matters: opt-outs, contacted people, customers and
// competitors stay out however high they score. Unknown companies are held, not guessed.
export function select(connections: Connection[], target = icp) {
  const seen = new Set<string>();
  return connections
    .toSorted(
      (a, b) =>
        Number(b.suppression === "Opted out") -
          Number(a.suppression === "Opted out") ||
        Number(!!b.suppression || !!b.facts?.exclude) -
          Number(!!a.suppression || !!a.facts?.exclude) ||
        priority(b, target) - priority(a, target) ||
        a.employee.localeCompare(b.employee),
    )
    .flatMap((p) => {
      if (seen.has(p.id)) return [];
      seen.add(p.id);
      const c = p.facts;
      const level = levelOf(p, target);
      const blocked =
        p.suppression ??
        c?.exclude ??
        (level === "student"
          ? "Student"
          : level === "other"
            ? "Outside target role"
            : !c?.task || !c.example
              ? "Hold · unverified company"
              : null);
      const reason =
        blocked ??
        [
          worked(p),
          contact(p),
          p.signal && (p.signalDays ?? 0) <= 90
            ? p.signal
            : `${p.role} at ${p.company} · ${c!.task}.`,
        ]
          .filter(Boolean)
          .join(" ");
      const variant =
        [...p.id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 2 === 0
          ? ("question" as const)
          : ("example" as const);
      const opener = blocked
        ? ""
        : opening(
            p.employee,
            p.name.split(" ")[0],
            `how are you putting together ${c!.task} at ${p.company}?`,
            c!.example!,
            p.shared,
            variant,
          );
      return [{ p, blocked, reason, opener, variant }];
    });
}
