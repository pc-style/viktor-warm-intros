import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import type { Connection } from "../convex/provider";
import { select } from "../convex/targeting";
import { employees, team } from "../convex/team";
import { voice } from "../convex/voice";
import { replies } from "../convex/conversation";
import { network as provider } from "../convex/provider";
import { page } from "../convex/world/pages";
import { alumni, type Row } from "../convex/world/people";

const networks = Object.fromEntries(
  await Promise.all(
    employees.map(async (e) => [e, await provider().connections("", e)]),
  ),
) as Record<string, Connection[]>;
const network = (employee: string) => networks[employee];

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
async function connected(employee: string) {
  vi.useFakeTimers();
  const t = convexTest(schema, import.meta.glob("../convex/**/*.ts"));
  const token = crypto.randomUUID();
  await t.action(api.provider.connect, { token, employee });
  const view = await t.query(api.intros.view, {
    token,
    employee,
    sales: false,
  });
  return { t, token, contacts: view!.contacts };
}

test("40 people work here, and each writes in their own voice", () => {
  // Sam takes the calls and has no network of his own.
  expect(employees).toHaveLength(39);
  const samples = employees.flatMap((e) => voice(e).samples);
  expect(new Set(samples).size).toBe(39 * 3);
});

test.each(employees)(
  "%s answers a prospect before asking anything back",
  (e) => {
    for (const text of ["can it use our own template?", "why switch?"])
      for (const line of replies(text, false, e))
        expect(line).not.toMatch(/^[^.!,]*\?/);
  },
);

test.each(employees)("%s has a network worth exploring", (employee) => {
  const known = network(employee);
  expect(known.length).toBeGreaterThanOrEqual(30);
  expect(known.length).toBeLessThanOrEqual(60);
  // Slack finds people by first name, so “skip Nadine” has to mean one person.
  const firsts = known.map((p) => p.name.split(" ")[0]);
  expect(new Set(firsts).size).toBe(known.length);
  const rows = select(known);
  const count = (blocked: string | null) =>
    rows.filter((r) => r.blocked === blocked).length;
  expect(count(null)).toBeGreaterThanOrEqual(3);
  expect(count(null)).toBeLessThan(known.length / 3);
  expect(count("Outside target role")).toBeGreaterThan(known.length / 3);
  expect(count("Existing customer") + count("Competitor")).toBeGreaterThan(0);
});

test.each([
  ["Nina", ["Maya Chen", "Jo Morris"]],
  ["Leo", ["Rosa Kim"]],
  ["Alex", ["Ben Cho"]],
])("%s still starts with the walkthrough", async (employee, first) => {
  const { contacts } = await connected(employee);
  expect(contacts.length).toBeGreaterThan(30);
  expect(contacts.slice(0, first.length).map((c) => c.profile.name)).toEqual(
    first,
  );
  // Nobody ruled out sits between the people who are queued.
  const queued = contacts.filter((c) => !c.blocked);
  expect(contacts.slice(0, queued.length)).toEqual(queued);
});

test("the queue holds the people written as prospects and nobody else", () => {
  const picked = new Set(
    employees.flatMap((e) =>
      select(network(e))
        .filter((r) => !r.blocked)
        .map((r) => r.p.name),
    ),
  );
  const prospects = (Object.values(alumni) as Row[][])
    .flat()
    .filter((row) => row[10]?.about)
    .map(([name]) => name)
    .concat("Maya Chen", "Jo Morris", "Rosa Kim", "Ben Cho");
  expect([...picked].sort()).toEqual(prospects.sort());
  for (const name of [
    "Ana Park", // student
    "Judith Amsel", // former CEO
    "Lotte Jansen", // office of the CEO
    "Leopold Wright", // assistant to the CEO
    "Ilse Vermeer", // CFO at a good company
    "Finlay Ross", // founder, unverified company
    "Patrice Duval", // CEO of a customer
    "Philippa Stone", // runs a competitor
    "Eli Foster", // opted out
  ])
    expect(picked).not.toContain(name);
});

test("a former teammate goes ahead of someone known from an event", () => {
  const [first] = select(network("Marcus")).filter((r) => !r.blocked);
  expect(first.p.workedTogether).toBe(true);
  expect(first.p.met).toMatch(/^Teammates at (Yokehaul|Stackpole & Reed)\.$/);
});

test("every new connection has a LinkedIn page that backs up the signal", () => {
  for (const employee of employees)
    for (const p of network(employee)) {
      if (!p.met) continue; // Written by hand in demoProfiles.ts.
      const { quote, mutual, older, month, before, studied } = page(p)!;
      expect(mutual, p.name).toContain(team[employee]);
      const started = `${p.details!.year}-${month}`;
      expect(before.from < started, p.name).toBe(true);
      if (!/student|intern\b/i.test(p.role))
        expect(studied[1], p.name).toBeLessThanOrEqual(
          Number(before.from.slice(0, 4)),
        );
      if (p.signal && p.signalKind !== "job")
        expect(quote, p.name).toBeTruthy();
      expect([p.details!.post, older[0]?.text].join("\n")).toContain(
        quote ?? "",
      );
    }
});

test("a connection nobody wrote anything extra about still gets a page", () => {
  const stranger = {
    ...network("Kofi").find((p) => p.met)!,
    id: "new-person",
    role: "Beekeeper",
    signal: undefined,
    signalKind: undefined,
    signalDays: undefined,
  };
  expect(page(stranger)).toMatchObject({
    quote: undefined,
    mutual: [],
    older: [],
    latest: { age: expect.stringMatching(/^\d+(d|w|mo)$/) },
    skills: [["Project management", expect.any(Number)], expect.anything()],
  });
  expect(page({ ...stranger, details: undefined })).toBeUndefined();
});

test("Viktor chat accepts a full network", async () => {
  const { t, token, contacts } = await connected("Kofi");
  expect(contacts.length).toBeGreaterThan(50);
  vi.stubGlobal("fetch", () => Promise.reject(Error("offline")));
  const failure = await t
    .action(api.drafting.ask, {
      token,
      employee: "Kofi",
      focus: "",
      recent: [],
      message: "Who did you rule out?",
    })
    .then(() => "", String);
  expect(failure).not.toContain("Invalid conversation");
});
