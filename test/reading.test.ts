import { convexTest } from "convex-test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { decision } from "../convex/conversation";
import { readRoles } from "../convex/roles";
import schema from "../convex/schema";
import { select } from "../convex/targeting";
import { knowTitles } from "./titles";

const modules = import.meta.glob([
  "../convex/**/*.ts",
  "!../convex/convex.config.ts",
]);
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 21, 10, 15));
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
// Answers by the fields each request asks for. Undefined fails the call.
function model(answer: (fields: object, input: any) => unknown) {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  const fetch = vi.fn(async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    const value = answer(
      body.output_config.format.schema.properties,
      JSON.parse(body.messages[0].content[0].text),
    );
    if (!value) return new Response(null, { status: 500 });
    return Response.json({
      stop_reason: "end_turn",
      content: [{ type: "text", text: JSON.stringify(value) }],
      usage: { input_tokens: 300, output_tokens: 20 },
    });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
function backend() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  return t;
}

// TOPIC: Test for reading job titles with AI (agency founder, role)
// WHY: A word list ruled out "Agency founder". Each title is paid for once.
test("the model decides what a title means, once per title", async () => {
  const fetch = model((_, titles: { id: number; title: string }[]) => ({
    roles: titles.map(({ id, title }) => ({
      id,
      level: title === "agency founder" ? "decider" : "other",
    })),
  }));
  const t = backend();
  const read = (...roles: string[]) =>
    t.action(async (ctx) => {
      const levelOf = await readRoles(ctx, "web:visitor", roles);
      return roles.map((role) => levelOf(role) ?? null);
    });
  expect(await read("Agency founder", "Founding engineer")).toEqual([
    "decider",
    "other",
  ]);
  expect(await read("agency founder ", "Founding engineer")).toEqual([
    "decider",
    "other",
  ]);
  expect(fetch).toHaveBeenCalledTimes(1);
  // Someone the word list rules out is messaged when the model says they qualify.
  const person = {
    id: "p",
    name: "Robin Vale",
    role: "Agency founder",
    company: "Example",
    employee: "Nina",
    workedTogether: false,
    facts: { task: "briefs", example: "draft briefs" },
  };
  expect(select([person])[0].blocked).toBe("Outside target role");
  expect(select([{ ...person, level: "decider" }])[0].blocked).toBeNull();
});
test("titles the model can't read stay unsaved, so the rules cover them", async () => {
  const fetch = model(() => undefined);
  const t = backend();
  const read = () =>
    t.action(async (ctx) => {
      const levelOf = await readRoles(ctx, "web:visitor", ["Founder"]);
      return levelOf("Founder") ?? null;
    });
  expect(await read()).toBeNull();
  await read();
  expect(fetch).toHaveBeenCalledTimes(2);
});

// Sends Maya's intro, then has her answer with the given text.
async function answered(text: string) {
  const t = backend();
  await knowTitles(t);
  const base = { token: "web:" + crypto.randomUUID(), employee: "Nina" };
  const maya = async () =>
    (await t.query(api.intros.view, { ...base, sales: false }))!.contacts.find(
      (c) => c.profile.id === "maya",
    )!;
  const cmd = (op: string, extra = {}) =>
    t.mutation(api.intros.command, { ...base, op, person: "maya", ...extra });
  const settle = async () => {
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(5);
      await t.finishInProgressScheduledFunctions();
    }
  };
  await t.action(api.provider.connect, base);
  await settle();
  await cmd("previewed", { text: (await maya()).opener });
  await cmd("jump");
  await settle();
  await cmd("inbound", { event: "1", text });
  const now = await maya();
  await settle();
  return { now, later: await maya(), cmd };
}
const drafts = {
  asksAboutBonus: false,
  unknown: "",
  direct: "happy to sort that out.",
  curious: "happy to. what matters most to you?",
  brief: "sounds good.",
};
const reads = (read?: object) =>
  model((fields) =>
    "stop" in fields ? read : "direct" in fields ? drafts : undefined,
  );
const read = { stop: false, answer: "open", resend: false };

// TOPIC: Test for reading a prospect's message with AI (not interested, declines, wants a call)
// WHY: Each message here is one the word list reads wrongly.
test("a polite no without any keyword closes the thread", async () => {
  const text = "we're all set on that front, but good luck with it!";
  expect(decision(text).closed).toBeNull();
  reads({ ...read, answer: "no" });
  const { now, later } = await answered(text);
  expect(now.blocked).toBeNull();
  expect(later).toMatchObject({
    blocked: "Not interested",
    drafting: false,
    choices: [],
  });
});
test("a no to something else keeps the thread open", async () => {
  const text = "Not interested in switching templates, but does it keep ours?";
  expect(decision(text).closed).toBe("Not interested");
  reads(read);
  const { later } = await answered(text);
  expect(later).toMatchObject({ blocked: null, source: "model", ending: "" });
  expect(later.choices).toHaveLength(3);
});
test("a call asked for in unlisted words gets the calendar link, and it can be sent", async () => {
  const text = "put me down for a quick one on thursday";
  expect(decision(text).offer).toBe(false);
  reads({ ...read, answer: "call" });
  const { later, cmd } = await answered(text);
  expect(later.choices[0]).toContain("https://cal.com/viktor/sam");
  await cmd("approve", { text: later.choices[0], revision: later.revision });
});
test("an explicit stop closes at once and never waits for the model", async () => {
  const fetch = reads(read);
  const { now } = await answered("please stop messaging me");
  expect(now.blocked).toBe("Opted out");
  const asked = fetch.mock.calls.map(([, o]) => String(o.body));
  expect(asked.some((body) => body.includes("stop messaging"))).toBe(false);
});
test("the rules decide when the model fails", async () => {
  reads(undefined);
  expect((await answered("no thanks")).later.blocked).toBe("Not interested");
  expect((await answered("can we set up a call?")).later.ending).toContain(
    "https://cal.com/viktor/sam",
  );
});
