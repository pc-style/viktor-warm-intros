import type { Connection } from "./provider";
import { opening } from "./voice";
export { calendar, replies } from "./conversation";
export const companies: Record<string, NonNullable<Connection["facts"]>> = {
  Northline: {
    overview: "Paid media agency · 18 employees · London",
    task: "weekly client reports",
    example: "draft one from the campaign numbers",
    sample:
      "“Spend held at $500. Signups rose from 20 to 25, so cost per signup fell from $25 to $20. Next week I’d test the new headline on a second audience.”",
  },
  Fieldwork: {
    overview: "Customer research studio · 32 employees · Berlin",
    task: "research briefs",
    example: "group interview quotes by theme",
    sample:
      "“Onboarding: 3 of 5 interviewees missed the invite button. One found it right away on mobile. Compare the two layouts before moving it.”",
  },
  Waypoint: {
    overview: "Recruiting firm · 12 employees · Toronto",
    task: "candidate shortlists",
    example: "draft a shortlist from interview notes",
    sample:
      "“Candidate A: led a team of four and shipped two migrations. Follow up on incident response before the client interview.”",
  },
  Sparrow: {
    overview: "Newsletter sponsorships · 24 employees · Austin",
    task: "sponsorship proposals",
    example: "draft a proposal from your rate card and past campaigns",
    sample:
      "“Try one placement in the Tuesday issue. The last two spots reached 8,000 readers each. Compare clicks before committing to a full month.”",
  },
  Metric: { exclude: "Existing customer" },
  Twin: { exclude: "Competitor" },
};
export function priority(p: Connection) {
  return (
    (p.workedTogether ? 8 : 0) +
    (p.signal ? 4 : 0) +
    ((p.lastContactDays ?? Infinity) <= 90 ? 2 : 0) +
    (p.about ? 1 : 0)
  );
}
export function select(connections: Connection[]) {
  const seen = new Set<string>();
  return connections
    .toSorted(
      (a, b) =>
        Number(b.suppression === "Opted out") -
          Number(a.suppression === "Opted out") ||
        Number(!!b.suppression || !!b.facts?.exclude) -
          Number(!!a.suppression || !!a.facts?.exclude) ||
        priority(b) - priority(a) ||
        a.employee.localeCompare(b.employee),
    )
    .flatMap((p) => {
      if (seen.has(p.id)) return [];
      seen.add(p.id);
      const c = p.facts;
      const title = p.role
        .toLowerCase()
        .split(/[,|;]|\b(?:ex-|former\b)/)[0]
        .replace(/[^a-z]+/g, " ")
        .trim();
      const blocked =
        p.suppression ??
        c?.exclude ??
        (/\b(student|intern|assistant|former|ex|advisor|adviser|office of|chief of staff)\b/.test(
          title,
        ) ||
        !/^(?:co )?(founder|cofounder|ceo|coo|cro|owner|managing director|president|chief (executive|revenue|operating) officer|sales (lead|director|vp)|(?:vp|vice president|head|director) (?:of )?sales)\b/.test(
          title,
        )
          ? "Outside target role"
          : !c?.task || !c.example
            ? "Hold · unverified company"
            : null);
      const reason =
        blocked ??
        [
          p.workedTogether ? "Former teammates." : "",
          p.lastContactDays != null
            ? `Last in touch ${p.lastContactDays} days ago.`
            : "",
          p.signal ?? `${p.role} at ${p.company} · ${c!.task}.`,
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
