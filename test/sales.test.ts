import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { openings } from "../convex/handoff";

const generateJSON = vi.hoisted(() => vi.fn());
vi.mock("../convex/model", async (original) => ({
  ...(await original<typeof import("../convex/model")>()),
  generateJSON,
}));
const modules = import.meta.glob("../convex/**/*.ts");
type Name = "Nina" | "Leo" | "Alex";
const written = {
  who: "Maya runs a paid media agency of 18 people in London.",
  connection: "Nina and Maya worked together at Brightside.",
  cares: "Keeping their own one-page template.",
  opener: "Hi Maya, Nina said you like your template. What has to stay in it?",
};
const usage = { inputTokens: 700, outputTokens: 90 };
const reply = (data: typeof written) => ({ data, usage, error: null });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 21, 10, 15));
  vi.spyOn(console, "warn").mockImplementation(() => {});
  generateJSON.mockReset().mockResolvedValue({
    data: null,
    usage: { inputTokens: 0, outputTokens: 0 },
    error: "disabled",
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function setup(employees: Name[] = ["Nina"]) {
  const t = convexTest(schema, modules),
    token = crypto.randomUUID();
  const advance = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    await t.finishInProgressScheduledFunctions();
    await vi.advanceTimersByTimeAsync(1);
    await t.finishInProgressScheduledFunctions();
  };
  const cmd = (op: string, extra: object = {}) =>
    t.mutation(api.intros.command, {
      token,
      op,
      employee: "Nina",
      person: "maya",
      ...extra,
    });
  const sell = (op: "won" | "paid", person = "maya") =>
    t.mutation(api.sales.update, { token, employee: "Alex", person, op });
  const inbox = async () =>
    (await t.query(api.intros.view, { token, sales: true, employee: "Alex" }))
      .contacts;
  const channel = async (employee: Name = "Alex") =>
    (await t.query(api.intros.view, { token, sales: false, employee }))
      .bookings;
  // Drives a sent intro to Sam's booking link through the employee's own commands.
  const link = async (
    employee: Name = "Nina",
    person = "maya",
    text = "Can we book a demo?",
  ) => {
    const who = { employee, person };
    await cmd("inbound", { ...who, text, event: "ask" });
    const state = await t.query(api.intros.view, {
      token,
      sales: false,
      employee,
    });
    const r = state.contacts.find((c) => c.profile.id === person)!;
    await cmd("approve", { ...who, text: r.choices[0], revision: r.revision });
    await advance(10);
  };
  const book = async (
    employee: Name = "Nina",
    person = "maya",
    text?: string,
  ) => {
    await link(employee, person, text);
    await cmd("book", { employee, person });
  };
  for (const employee of employees)
    await t.action(api.provider.connect, { token, employee });
  await advance(900010);
  return { t, token, advance, cmd, sell, inbox, channel, link, book };
}

// TOPIC: Test for private threads (privacy, Sales can't see)
// WHY: Checks every place Sales can look, not only the inbox.
test("a private thread never reaches the inbox, #sales, the summary writer or Sales actions", async () => {
  generateJSON.mockResolvedValue(reply(written));
  const { t, token, advance, cmd, sell, inbox, channel, book } = await setup([
    "Nina",
    "Leo",
  ]);
  await cmd("private");
  await book();
  await advance(60000);
  const everySalesSurface = async () =>
    JSON.stringify([
      await inbox(),
      await channel("Nina"),
      await channel("Leo"),
      await channel("Alex"),
      (await t.query(api.intros.view, { token, sales: true, employee: "Nina" }))
        .bookings,
    ]);
  expect(await everySalesSurface()).toContain("Rosa Kim");
  expect(await everySalesSurface()).not.toMatch(/Maya|Northline|Brightside/);
  expect(generateJSON).not.toHaveBeenCalled();
  await expect(sell("won")).rejects.toThrow("Not shared");

  await cmd("share");
  await advance(10);
  expect((await inbox()).find((c) => c.profile.id === "maya")).toMatchObject({
    stage: "Booked",
    brief: written,
    briefed: true,
  });
  expect(await channel()).toMatchObject([{ person: "maya", employee: "Nina" }]);
});

test("a thread can be hidden until the call is booked, and never after", async () => {
  const { cmd, sell, inbox, channel, link } = await setup(["Nina", "Leo"]);
  await link();
  await cmd("private");
  expect(JSON.stringify(await inbox())).not.toContain("Maya");
  await cmd("share");
  await cmd("book");
  const maya = async () =>
    (await inbox()).find((c) => c.profile.id === "maya")?.stage;
  await expect(cmd("private")).rejects.toThrow("Sam needs this thread");
  expect(await maya()).toBe("Booked");
  await sell("won");
  await expect(cmd("private")).rejects.toThrow("Sam needs this thread");
  expect(await maya()).toBe("Won");

  const rosa = { employee: "Leo", person: "rosa" };
  await link("Leo", "rosa");
  await cmd("private", rosa);
  await cmd("book", rosa);
  await cmd("private", rosa);
  expect(JSON.stringify([await inbox(), await channel()])).not.toContain(
    "Rosa",
  );
});

test("a booked thread hidden by disconnecting never reaches the model", async () => {
  generateJSON.mockResolvedValue(reply(written));
  const { advance, cmd, book } = await setup();
  await book();
  await cmd("disconnect");
  await advance(60000);
  expect(generateJSON).not.toHaveBeenCalled();
});

test("Sam gets a different slot for every call, and hidden calls still take theirs", async () => {
  const { cmd, inbox, channel, book } = await setup(["Nina", "Leo"]);
  await cmd("private");
  await book("Nina", "maya", "Can we book a demo for next week?");
  expect(await channel()).toEqual([]);
  await book("Leo", "rosa", "Can we schedule a call next week?");
  // Monday 28 December, 10:00. Maya already has 2:30 PM.
  const callAt = Date.UTC(2026, 11, 28, 10);
  expect((await inbox())[0]).toMatchObject({ callAt, stage: "Booked" });
  expect(await channel()).toMatchObject([{ person: "rosa", callAt }]);
  await cmd("share");
  expect(await channel()).toMatchObject([
    { person: "maya", callAt: Date.UTC(2026, 11, 28, 14, 30) },
    { person: "rosa", callAt },
  ]);
});

const at = (text: string) => Date.parse(text + "Z");
test.each([
  // Friday evening. A call can't be the same day or on a weekend.
  ["2026-12-11T18:00", "Can we book a demo?", "2026-12-14T14:30"],
  ["2026-12-14T09:00", "can we book a demo for next week?", "2026-12-21T14:30"],
  ["2026-12-13T09:00", "Next week works", "2026-12-14T14:30"],
  ["2026-12-14T09:00", "How about Thursday morning?", "2026-12-17T10:00"],
  ["2026-12-14T09:00", "Not Tuesday. Wednesday?", "2026-12-16T14:30"],
  ["2026-12-14T09:00", "I can’t do Tuesday", "2026-12-15T14:30"],
  ["2026-12-07T09:00", "Next week, Friday afternoon", "2026-12-18T14:30"],
  ["2026-12-14T14:00", "Are you free today?", "2026-12-14T15:00"],
  ["2026-12-14T16:00", "Are you free today?", "2026-12-15T14:30"],
  ["2026-12-24T09:00", "Can we talk tomorrow?", "2026-12-28T14:30"],
])("booked %s after “%s”, the call is %s", (booked, body, expected) => {
  const now = at(booked);
  const ask = { incoming: true, body, _creationTime: now };
  const [first] = openings(now, [ask]).take(1);
  expect(new Date(first).toISOString()).toBe(
    new Date(at(expected)).toISOString(),
  );
});

test("“next week” counts from when they wrote it, and their latest wish wins", () => {
  const ask = (body: string, when: string, incoming = true) => ({
    incoming,
    body,
    _creationTime: at(when),
  });
  const friday = ask("next week?", "2026-12-11T17:00");
  const monday = at("2026-12-14T09:00");
  const first = (messages: ReturnType<typeof ask>[]) =>
    new Date([...openings(monday, messages).take(1)][0]).toISOString();
  expect(first([friday])).toBe("2026-12-15T14:30:00.000Z");
  expect(
    first([
      ask("Thursday is good for Sam", "2026-12-14T08:59", false),
      ask("Great, thanks!", "2026-12-14T08:58"),
      ask("Actually Wednesday", "2026-12-14T08:00"),
      friday,
    ]),
  ).toBe("2026-12-16T14:30:00.000Z");
});

test("every opening is a London working hour, after the booking, and unique", () => {
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  for (const booked of [at("2026-06-26T10:20"), at("2026-12-22T10:20")]) {
    const slots = [...openings(booked, []).take(200)];
    expect(new Set(slots).size).toBe(200);
    expect(Math.min(...slots)).toBeGreaterThan(booked);
    for (const slot of slots)
      expect(hour.format(slot)).toMatch(
        /^(Mon|Tue|Wed|Thu|Fri),? (09|1[0-6]):[03]0$/,
      );
  }
});

test("disconnecting LinkedIn hides booked leads and their #sales posts", async () => {
  const { cmd, sell, inbox, channel, book } = await setup();
  await book();
  expect(await channel()).toHaveLength(1);
  await cmd("disconnect");
  expect(await inbox()).toEqual([]);
  expect(await channel()).toEqual([]);
  await expect(sell("won")).rejects.toThrow("Not shared");
});

test("the summary sees only this shared thread, and #sales never quotes it", async () => {
  generateJSON.mockResolvedValue(reply(written));
  const { token, advance, cmd, inbox, channel, book } = await setup([
    "Nina",
    "Leo",
  ]);
  await cmd("inbound", { text: "We keep client names out.", event: "names" });
  await book();
  await advance(10);
  const sent = JSON.stringify(generateJSON.mock.calls);
  expect(sent).toContain("We keep client names out.");
  expect(sent).toContain("our Fridays at Brightside");
  expect(sent).not.toMatch(/Rosa|Fieldwork|Jo Morris/);
  expect(sent).not.toContain(token);
  expect((await inbox())[0].brief).toEqual(written);
  expect(JSON.stringify(await channel())).not.toMatch(/client names|template/);
});

test.each([
  ["no model", "disabled"],
  ["an invented number", "invalid_draft"],
])("falls back to known facts on %s", async (_, failure) => {
  if (failure === "invalid_draft")
    generateJSON.mockResolvedValue(
      reply({ ...written, who: "Maya runs a team of 250." }),
    );
  const { advance, cmd, inbox, book } = await setup();
  await cmd("inbound", { text: "Can it use our template?", event: "tpl" });
  await book();
  await advance(10);
  const [lead] = await inbox();
  expect(lead).toMatchObject({ briefing: false, briefed: false });
  expect(console.warn).toHaveBeenCalledWith(expect.stringContaining(failure));
  expect(lead.brief!.who).toContain("Paid media agency, 18 employees");
  expect(lead.brief!.connection).toContain("Worked with Nina");
  expect(lead.brief!.cares).toBe(
    "Using their own template. “Can we book a demo?”",
  );
  expect(lead.brief!.opener).toMatch(/^Hi Maya, I’m Sam\. Nina told me/);
  // Sharing a thread that is already shared must not pay for another try.
  const calls = generateJSON.mock.calls.length;
  await cmd("share");
  await advance(10);
  expect(generateJSON).toHaveBeenCalledTimes(calls);
});

test("an opt-out is never presented as something the prospect cares about", async () => {
  const { cmd, inbox } = await setup();
  await cmd("inbound", { text: "No thanks, please remove me.", event: "no" });
  expect((await inbox())[0]).toMatchObject({
    stage: "Closed",
    status: "Opted out",
    brief: { cares: "" },
  });
});

test("a lead moves from intro to paid bonus, with booked calls listed first", async () => {
  const { advance, cmd, sell, inbox, book } = await setup(["Nina", "Leo"]);
  const stages = async () =>
    (await inbox()).map((c) => [c.profile.id, c.stage]);
  const at = async (person: string) =>
    (await inbox()).find((c) => c.profile.id === person)!.lastActivity;
  await expect(sell("won")).rejects.toThrow("ready");
  await advance(1000);
  await cmd("inbound", {
    employee: "Leo",
    person: "rosa",
    text: "What is it?",
    event: "q",
  });
  expect(await stages()).toEqual([
    ["rosa", "Replied"],
    ["maya", "Intro sent"],
  ]);
  await book();
  await expect(sell("paid")).rejects.toThrow("ready");
  const ask = (event: string) =>
    cmd("inbound", { employee: "Leo", person: "rosa", text: "And?", event });
  await advance(1000);
  await ask("q2");
  expect(await stages()).toEqual([
    ["maya", "Booked"],
    ["rosa", "Replied"],
  ]);
  const booked = await at("maya");
  await advance(1000);
  await sell("won");
  expect((await inbox())[0]).toMatchObject({ stage: "Won", won: true });
  expect((await inbox())[0].paidAt).toBeUndefined();
  expect(await at("maya")).toBeGreaterThan(booked);
  await advance(1000);
  await ask("q3");
  await advance(1000);
  await sell("paid");
  // Paying a bonus is bookkeeping. It must not reorder the list under the rep.
  expect((await stages())[1]).toEqual(["maya", "Won"]);
  const { paidAt } = (await inbox())[1];
  expect(paidAt).toBeGreaterThan(0);
  await advance(1000);
  await sell("paid");
  expect((await inbox())[1].paidAt).toBe(paidAt);
});

test("behind the gateway only Sales can mark a referral won", async () => {
  vi.stubEnv("INTRO_PROVIDER", "gateway");
  vi.stubEnv(
    "INTRO_MEMBERS",
    JSON.stringify({
      nina: { workspace: "acme", employee: "Nina" },
      sam: { workspace: "acme", sales: true },
    }),
  );
  const t = convexTest(schema, modules);
  const args = {
    token: "",
    employee: "Nina",
    person: "p1",
    op: "won",
  } as const;
  await expect(
    t
      .withIdentity({ tokenIdentifier: "nina" })
      .mutation(api.sales.update, args),
  ).rejects.toThrow("Unauthorized");
  await expect(
    t.withIdentity({ tokenIdentifier: "sam" }).mutation(api.sales.update, args),
  ).rejects.toThrow("Not shared");
});
