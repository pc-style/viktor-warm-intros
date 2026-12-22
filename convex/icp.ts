// TOPIC: Target customer (ICP, ideal customer profile, roles, company size, industry)
// WHY: One file, so Sales can retarget without touching the scoring code.
// Who Viktor looks for. Change this file to retarget; scores and explanations follow it.
export const icp = {
  // Matched against the start of someone's current title. Anyone outside both lists is ruled out.
  deciders: [
    "founder",
    "cofounder",
    "owner",
    "president",
    "managing director",
    "ceo",
    "chief executive officer",
    "coo",
    "chief operating officer",
  ],
  leads: [
    "cro",
    "chief revenue officer",
    "sales lead",
    "sales director",
    "director of sales",
    "sales vp",
    "vp of sales",
    "vice president of sales",
    "head of sales",
  ],
  // A company outside these still qualifies, but ranks lower.
  headcount: { min: 5, max: 50 },
  industries: [
    "Advertising services",
    "Market research",
    "Staffing and recruiting",
    "Newsletter publishing",
  ],
};
export type ICP = typeof icp;
