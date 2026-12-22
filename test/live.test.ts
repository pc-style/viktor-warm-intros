import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { predict } from "../src/lib/optimistic";

const modules = import.meta.glob("../convex/**/*.ts");
// INTRO_MODEL_URL turns generation on here, whichever provider convex/model.ts calls.
let model: () => Promise<never>;
vi.mock("../convex/model", () => ({
  generateJSON: () => model(),
  modelEnabled: () => !!process.env.INTRO_MODEL_URL,
}));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
async function setup() {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 21, 10, 15));
  const t = convexTest(schema, modules),
    token = "web:" + crypto.randomUUID(),
    who = { token, employee: "Nina" };
  const connect = () => t.action(api.provider.connect, who);
  await connect();
  const view = () => t.query(api.intros.view, { ...who, sales: false });
  const maya = async () =>
    (await view())!.contacts.find((c) => c.profile.id === "maya")!;
  const advance = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    await t.finishInProgressScheduledFunctions();
    await vi.advanceTimersByTimeAsync(1);
    await t.finishInProgressScheduledFunctions();
  };
  const run = async (op: string, text?: string) => {
    const { opener, revision } = await maya();
    await t.mutation(api.intros.command, {
      ...who,
      op,
      person: "maya",
      revision,
      text,
      original: op === "edit" ? opener : undefined,
      event: crypto.randomUUID(),
    });
  };
  const preview = async () => run("previewed", (await maya()).opener);
  return { connect, view, maya, advance, run, preview };
}

test("optimistic clicks show what the server then confirms", async () => {
  const { view, maya, advance, run, preview } = await setup();
  const shown = (v: Awaited<ReturnType<typeof view>>) => ({
    paused: v!.paused,
    contacts: v!.contacts,
  });
  async function check(op: string, text?: string) {
    const before = await view(),
      { revision } = await maya();
    const intent = { op, person: "maya", revision, text };
    const guess = predict(before, intent);
    expect(guess, op).not.toEqual(before);
    await run(op, text);
    const after = await view();
    if (op === "inbound") {
      const last = (v: typeof before) =>
        v!.contacts.find((c) => c.profile.id === "maya")!.history.at(-1);
      expect(last(guess)).toMatchObject({ body: text, incoming: true });
      expect(last(after)).toMatchObject({ body: text, incoming: true });
      // The confirmed message has a new revision, so the guess can't add it twice.
      expect(predict(after, intent)).toEqual(after);
    } else expect(shown(guess), op).toEqual(shown(after));
  }
  await preview();
  await check("private");
  await check("share");
  await check("pause");
  await run("resume");
  await preview();
  await check("edit", " hey Maya, still doing Fridays? ");
  await preview();
  await check("jump");
  await advance(10);
  await check("advance");
  await advance(1600);
  await check("reject");
  await run("restore");
  const [reply] = (await maya()).choices;
  await check("approve", reply);
  await advance(10);
  await check("inbound", "can we book a demo?");
  await check("approve", (await maya()).choices[0]);
  await advance(10);
  await check("book");
  await check("convert");
});

test("a prospect types only while a reply is on its way", async () => {
  const { connect, maya, advance, run, preview } = await setup();
  await preview();
  await run("jump");
  await advance(10);
  await advance(16000);
  expect((await maya()).typing).toBeFalsy();
  await advance(1500);
  expect(await maya()).toMatchObject({ typing: true, revision: 1 });
  // The reply never comes, so reconnecting must not show someone typing forever.
  await run("disconnect");
  await advance(6000);
  await connect();
  expect(await maya()).toMatchObject({ typing: false, revision: 1 });
});

test("retrying a failed draft gets its own 30 seconds and a new preview", async () => {
  vi.stubEnv("INTRO_MODEL_URL", "http://model.test");
  model = () => Promise.reject(Error("down"));
  const { maya, advance, run, preview } = await setup();
  await advance(10);
  expect(await maya()).toMatchObject({
    source: "template",
    awaitingPreview: true,
  });
  await preview();
  await advance(20000);

  model = () => new Promise(() => {});
  await run("redraft");
  await expect(run("redraft")).rejects.toThrow();
  // The first attempt's limit passes 10 seconds from now. It must not end this one.
  await vi.advanceTimersByTimeAsync(15000);
  expect((await maya()).drafting).toBe(true);
  expect((await maya()).due).toBeUndefined();
  await vi.advanceTimersByTimeAsync(15100);
  expect(await maya()).toMatchObject({
    drafting: false,
    source: "template",
    awaitingPreview: true,
  });
});

test("a model that never answers leaves a usable template, and edits outrank a retry", async () => {
  vi.stubEnv("INTRO_MODEL_URL", "http://model.test");
  model = () => new Promise(() => {});
  const { maya, run, preview } = await setup();
  await vi.advanceTimersByTimeAsync(29000);
  expect((await maya()).drafting).toBe(true);
  await vi.advanceTimersByTimeAsync(1100);
  expect(await maya()).toMatchObject({ drafting: false, source: "template" });
  await preview();
  await run("edit", "hey Maya, my own words");
  await expect(run("redraft")).rejects.toThrow();
  expect((await maya()).opener).toBe("hey Maya, my own words");
});
