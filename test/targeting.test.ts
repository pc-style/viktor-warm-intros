import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import type { Connection } from "../convex/provider";
import schema from "../convex/schema";
import { api, internal } from "../convex/_generated/api";
import { icp } from "../convex/icp";
import { explain, select } from "../convex/targeting";

const base: Connection = {
  id: "p",
  name: "Robin Vale",
  role: "Founder",
  company: "Example",
  employee: "Nina",
  workedTogether: false,
  facts: { task: "briefs", example: "draft briefs" },
};
// TOPIC: Test for scoring (ranking, points, boundaries)
// WHY: Checks both sides of each cutoff, such as 30 and 31 days, where scoring mistakes hide.
const points = (p: Partial<Connection>) =>
  explain({ ...base, ...p }, null).factors.map((f) => f.points);

test.each<[string, Partial<Connection>, number]>([
  ["a stranger", {}, 0],
  ["former teammates", { workedTogether: true }, 30],
  ["5 months together", { workedTogether: true, overlapMonths: 5 }, 30],
  ["6 months together", { workedTogether: true, overlapMonths: 6 }, 34],
  ["12 months together", { workedTogether: true, overlapMonths: 12 }, 37],
  ["23 months together", { workedTogether: true, overlapMonths: 23 }, 37],
  ["24 months together", { workedTogether: true, overlapMonths: 24 }, 40],
  ["overlap without working together", { overlapMonths: 24 }, 0],
  ["in touch today", { lastContactDays: 0 }, 10],
  ["in touch 30 days ago", { lastContactDays: 30 }, 10],
  ["in touch 31 days ago", { lastContactDays: 31 }, 6],
  ["in touch 91 days ago", { lastContactDays: 91 }, 3],
  ["in touch 366 days ago", { lastContactDays: 366 }, 0],
])("connection: %s", (_, p, expected) => expect(points(p)[0]).toBe(expected));

test.each<[string, Partial<Connection>, number]>([
  ["decision maker, nothing else known", {}, 12],
  ["sales lead", { role: "VP, Sales" }, 8],
  ["smallest target team", { facts: { headcount: 5 } }, 21],
  ["largest target team", { facts: { headcount: 50 } }, 21],
  ["team too large", { facts: { headcount: 51 } }, 12],
  ["team too small", { facts: { headcount: 4 } }, 12],
  ["target industry", { facts: { industry: "market Research" } }, 21],
  ["other industry", { facts: { industry: "Oil and gas" } }, 12],
])("fit: %s", (_, p, expected) => expect(points(p)[1]).toBe(expected));

test.each<[string, Partial<Connection>, number]>([
  ["none", {}, 0],
  ["fresh post", { signalKind: "post", signalDays: 30 }, 20],
  ["ageing post", { signalKind: "post", signalDays: 31 }, 10],
  ["new job", { signalKind: "job", signalDays: 3 }, 16],
  ["hiring", { signalKind: "hiring", signalDays: 90 }, 6],
  ["stale", { signalKind: "job", signalDays: 91 }, 0],
  ["undated", { signalKind: "post" }, 0],
])("timing: %s", (label, p, expected) =>
  expect(
    points({ ...p, signal: label === "none" ? undefined : "News." })[2],
  ).toBe(expected),
);

test("explains hits and misses in plain words, and drops stale news from the reason", () => {
  const p: Connection = {
    ...base,
    workedTogether: true,
    overlapMonths: 26,
    lastContactDays: 1,
    signal: "Robin joined Example.",
    signalKind: "job",
    signalDays: 120,
    facts: { ...base.facts, headcount: 1200 },
  };
  expect(explain(p, null)).toMatchObject({
    score: 62,
    factors: [
      { detail: "Worked together for 2 years. Last in touch yesterday." },
      {
        detail: "Founder · 1,200 people (we look for 5–50) · industry unknown",
      },
      {
        detail: "Robin joined Example. Started 120 days ago, too old to count.",
      },
    ],
  });
  expect(select([p])[0].reason).toBe(
    "Worked together for 2 years. Last in touch yesterday. Founder at Example · briefs.",
  );
});

test.each([
  ["Student at Leeds", "Student"],
  ["MBA candidate", "Student"],
  ["Founder at Student Hub", null],
  ["Founder’s Associate", "Outside target role"],
  ["COO & Chief of Staff", "Outside target role"],
  ["Director, Sales", null],
  ["Director, Design", "Outside target role"],
])("role: %s", (role, blocked) =>
  expect(select([{ ...base, role }])[0].blocked).toBe(blocked),
);

test("the strongest exclusion is the one reported", () => {
  const student = {
    ...base,
    role: "Student",
    facts: { exclude: "Competitor" },
  };
  expect(select([student])[0].blocked).toBe("Competitor");
  expect(select([{ ...student, suppression: "Opted out" }])[0].blocked).toBe(
    "Opted out",
  );
});

test("a different ICP changes who qualifies and who comes first", () => {
  const people = [
    { ...base, id: "small", facts: { ...base.facts, headcount: 20 } },
    { ...base, id: "large", facts: { ...base.facts, headcount: 900 } },
    { ...base, id: "cto", role: "CTO" },
  ];
  const run = (target?: typeof icp) =>
    select(people, target).map((r) => [r.p.id, r.blocked]);
  expect(run()).toEqual([
    ["small", null],
    ["large", null],
    ["cto", "Outside target role"],
  ]);
  expect(
    run({
      ...icp,
      deciders: ["CTO"],
      leads: ["Founder"],
      headcount: { min: 500, max: 1000 },
    }),
  ).toEqual([
    ["large", null],
    ["cto", null],
    ["small", null],
  ]);
});

const modules = import.meta.glob("../convex/**/*.ts");
afterEach(() => void vi.useRealTimers());
test("each employee sees why, and the closer connection keeps the intro over fresher news", async () => {
  vi.useFakeTimers();
  const t = convexTest(schema, modules),
    token = crypto.randomUUID();
  const contacts = async (employee: string) =>
    (await t.query(api.intros.view, { token, sales: false, employee }))!
      .contacts;
  for (const employee of ["Nina", "Alex"])
    await t.action(api.provider.connect, { token, employee });
  const nina = await contacts("Nina");
  expect(nina.slice(0, 2).map((c) => [c.profile.id, c.why.score])).toEqual([
    ["maya", 97],
    ["jo", 52],
  ]);
  const excluded = [...nina, ...(await contacts("Alex"))]
    .filter((c) => c.blocked)
    .map((c) => c.why.excluded);
  expect(excluded).toEqual(
    expect.arrayContaining([
      "A teammate already wrote to Priya",
      "Ana is still a student",
      "I couldn’t verify Dana’s company",
      "Metric is already a customer",
      "Twin competes with us",
    ]),
  );
  // Leo scores Jo at 53 to Nina's 52, but Nina spoke to her more recently.
  const jo = nina.find((c) => c.profile.id === "jo")!.profile;
  const leo = { ...jo, employee: "Leo", role: "Founder", lastContactDays: 200 };
  expect(explain(leo, null).score).toBe(53);
  await t.mutation(internal.intros.importNetwork, {
    token,
    employee: "Leo",
    account: "leo",
    remote: false,
    profiles: [leo],
  });
  expect(await contacts("Leo")).toEqual([]);
  expect((await contacts("Nina")).map((c) => c.profile.id)).toContain("jo");
});
