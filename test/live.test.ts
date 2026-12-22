import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { knowTitles } from "./titles";
import { api } from "../convex/_generated/api";
import type { ModelResult } from "../convex/model";
import type { View } from "../src/lib/live";
import { predict } from "../src/lib/optimistic";

const modules = import.meta.glob("../convex/**/*.ts");
const usage = { inputTokens: 0, outputTokens: 0 };
const down = async (): Promise<ModelResult<object>> => ({
  data: null,
  usage,
  error: "network",
});
const says = (data: object) =>
  vi.fn<typeof down>(async () => ({ data, usage, error: null }));
const hung = () => new Promise<never>(() => {});
let model: typeof down | undefined;
vi.mock("../convex/model", () => ({
  generateJSON: () => model!(),
  modelEnabled: () => !!model,
}));
afterEach(() => {
  vi.useRealTimers();
  model = undefined;
});
async function setup() {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 21, 10, 15));
  const t = convexTest(schema, modules),
    token = "web:" + crypto.randomUUID(),
    who = { token, employee: "Nina" };
  const connect = () => t.action(api.provider.connect, who);
  await knowTitles(t);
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
  // Only the server knows these times, so a guess leaves them for its answer.
  const shown = (v: View) => ({
    paused: v!.paused,
    contacts: v!.contacts.map(
      ({ lastActivity, bookedAt, callAt, wonAt, ...c }) => c,
    ),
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
      const last = (v: View) =>
        v!.contacts.find((c) => c.profile.id === "maya")!.history.at(-1);
      expect(last(guess)).toMatchObject({ body: text, incoming: true });
      expect(last(after)).toMatchObject({ body: text, incoming: true });
      // The confirmed message has a new revision, so the guess can't add it twice.
      expect(predict(after, intent)).toEqual(after);
    } else expect(shown(guess), op).toEqual(shown(after));
  }
  await preview();
  // Only the server knows who is next after these, so compare the person clicked.
  for (const op of ["skip", "unskip"]) {
    const guess = predict(await view(), { op, person: "maya", revision: 0 });
    await run(op);
    const { blocked, why } = await maya();
    expect(guess!.contacts.find((c) => c.profile.id === "maya")).toMatchObject({
      blocked,
      why,
    });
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

test("a prospect who sends nothing stops typing, even when the model never answers", async () => {
  const { maya, advance, run, preview } = await setup();
  await preview();
  await run("jump");
  await advance(10);
  const silent = (model = says({ move: "ignore", text: "" }));
  await run("advance");
  expect((await maya()).typing).toBe(true);
  // They're already writing, so a second click must not pay for a second reply.
  await run("advance");
  await advance(10);
  expect(await maya()).toMatchObject({ typing: false, revision: 1 });
  expect(silent).toHaveBeenCalledOnce();

  model = hung;
  await run("advance");
  await vi.advanceTimersByTimeAsync(29000);
  expect((await maya()).typing).toBe(true);
  await vi.advanceTimersByTimeAsync(1100);
  expect(await maya()).toMatchObject({ typing: false, revision: 1 });
});

test("retrying failed reply drafts asks the model again", async () => {
  const { maya, advance, run, preview } = await setup();
  await preview();
  await run("jump");
  await advance(10);
  model = down;
  await run("inbound", "we already do that by hand");
  await advance(10);
  expect(await maya()).toMatchObject({ source: "template", revision: 2 });
  model = says({
    asksAboutBonus: false,
    unknown: "",
    direct: "makes sense, that’s how we started too",
    curious: "makes sense. who puts it together?",
    brief: "ha, been there",
  });
  await run("redraft");
  await advance(10);
  const { source, choices } = await maya();
  expect(source).toBe("model");
  expect(choices).toContain("ha, been there");
});

test("retrying a failed draft gets its own 30 seconds and a new preview", async () => {
  model = down;
  const { maya, advance, run, preview } = await setup();
  await advance(10);
  expect(await maya()).toMatchObject({
    source: "template",
    awaitingPreview: true,
  });
  await preview();
  await advance(20000);

  model = hung;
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

  // A skip throws the unfinished retry away, so undoing it has to start another.
  await preview();
  await run("redraft");
  await run("skip");
  await run("unskip");
  expect((await maya()).drafting).toBe(true);
});

test("a model that never answers leaves a usable template, and edits outrank a retry", async () => {
  model = hung;
  const { maya, run, preview } = await setup();
  await vi.advanceTimersByTimeAsync(29000);
  expect((await maya()).drafting).toBe(true);
  await vi.advanceTimersByTimeAsync(1100);
  expect(await maya()).toMatchObject({ drafting: false, source: "template" });
  await preview();
  await run("edit", "hey Maya, my own words");
  await expect(run("redraft")).rejects.toThrow();
  // Undoing a skip writes a missing draft, and this one isn't missing.
  await run("skip");
  await run("unskip");
  expect(await maya()).toMatchObject({
    drafting: false,
    opener: "hey Maya, my own words",
  });
});
