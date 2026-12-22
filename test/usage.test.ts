import { convexTest } from "convex-test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { knowTitles } from "./titles";
import { api } from "../convex/_generated/api";
import { recordUsage } from "../convex/usage";

const modules = import.meta.glob([
  "../convex/**/*.ts",
  "!../convex/convex.config.ts",
]);
const password = "correct-horse-battery";
const day = "2026-12-21";
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${day}T10:00:00Z`));
  vi.stubEnv("ADMIN_PASSWORD", password);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Call = Parameters<typeof recordUsage>[1];
const call: Call = {
  feature: "chat",
  error: null,
  usage: { inputTokens: 0, outputTokens: 0 },
  latencyMs: 100,
  session: "web:fictional-visitor",
};
function setup() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  return {
    t,
    log: (extra: Partial<Call> = {}) =>
      t.action((ctx) => recordUsage(ctx, { ...call, ...extra })),
    today: async (date = day) =>
      (await t.mutation(api.usage.today, { password, day: date }))!,
  };
}

test("prices each call by its own prompt length", async () => {
  const { log, today } = setup();
  const usd = async () => (await today()).totals!.nanoUSD / 1e9;
  // $0.10 in and $0.50 out per million tokens, up to and including 100,000.
  await log({ usage: { inputTokens: 100_000, outputTokens: 1_000 } });
  expect(await usd()).toBeCloseTo(0.0105, 9);
  // One token more and the whole call costs five times as much.
  await log({ usage: { inputTokens: 100_001, outputTokens: 1_000 } });
  expect(await usd()).toBeCloseTo(0.0630005, 9);
});

test("totals reset at UTC midnight while recent failures stay visible", async () => {
  const { log, today } = setup();
  vi.setSystemTime(new Date("2026-12-20T23:59:59Z"));
  await log({ error: "http_529", latencyMs: 9000 });
  vi.setSystemTime(new Date(`${day}T00:00:01Z`));
  await log({
    error: "invalid_draft",
    usage: { inputTokens: 40, outputTokens: 7 },
  });
  await log();
  const usage = await today();
  expect(usage.totals).toMatchObject({
    ok: 1,
    fallback: 1,
    limited: 0,
    error: 0,
    inputTokens: 40,
    outputTokens: 7,
  });
  expect(usage.p95).toBe(100);
  expect(usage.failures.map((f) => f.reason)).toEqual([
    "invalid_draft",
    "http_529",
  ]);
  expect((await today("2026-12-20")).totals!.error).toBe(1);
});

test("latency percentiles skip calls a limit refused", async () => {
  const { log, today } = setup();
  for (let i = 20; i >= 1; i--) await log({ latencyMs: i * 100 });
  for (let i = 0; i < 30; i++) await log({ error: "http_429", latencyMs: 0 });
  expect(await today()).toMatchObject({
    p50: 1000,
    p95: 1900,
    totals: { limited: 30 },
  });
});

test("logs intros, replies and chat with what the visitor got", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  const models = new Set<string>();
  let respond = (_drafting: boolean): unknown => null;
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const { model, max_tokens } = JSON.parse(String(init.body));
    models.add(model);
    vi.setSystemTime(Date.now() + 5);
    return Response.json({
      stop_reason: "end_turn",
      content: [
        { type: "text", text: JSON.stringify(respond(max_tokens === 400)) },
      ],
      usage: { input_tokens: 800, output_tokens: 40 },
    });
  });
  const { t, today } = setup();
  await knowTitles(t);
  const token = crypto.randomUUID();
  const settle = async () => {
    await vi.advanceTimersByTimeAsync(50);
    await t.finishInProgressScheduledFunctions();
  };
  const command = (op: string, extra = {}) =>
    t.mutation(api.intros.command, {
      token,
      employee: "Nina",
      person: "maya",
      op,
      ...extra,
    });
  const ask = () =>
    t.action(api.drafting.ask, {
      token,
      employee: "Nina",
      focus: "maya",
      recent: [],
      message: "Why Maya?",
    });

  // Asking for a password fails our own checks.
  respond = () => ({ drafts: ["How do you share your password?"] });
  await t.action(api.provider.connect, { token, employee: "Nina" });
  await settle();
  respond = () => ({
    intent: "answer",
    person: "",
    text: "You worked together.",
  });
  await ask();
  respond = () => "not the schema";
  await ask();
  // Maya's intro goes out, so Nina's second contact gets a draft.
  await command("jump");
  await settle();
  respond = () => ({
    asksAboutBonus: false,
    unknown: "",
    direct: "happy to set that up.",
    curious: "happy to. what should Sam prepare?",
    brief: "let’s do it.",
  });
  await command("inbound", { event: "a", text: "Can we schedule a call?" });
  await settle();
  // An abort at the deadline: no usage reported, though it may still be billed.
  vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
  vi.stubGlobal("fetch", async () => {
    throw Error("aborted");
  });
  await ask();

  const rows = await t.run((ctx) => ctx.db.query("modelCalls").take(20));
  expect(rows.map((r) => [r.feature, r.outcome, r.reason])).toEqual([
    ["intro", "fallback", "unsafe_output"],
    ["chat", "ok", undefined],
    ["chat", "fallback", "invalid_output"],
    ["intro", "fallback", "invalid_output"],
    ["intent", "fallback", "invalid_output"],
    ["reply", "ok", undefined],
    ["chat", "error", "timeout"],
  ]);
  // The logged model must be the one we pay for, or the price is wrong.
  expect([...models]).toEqual([rows[0].model]);
  expect(rows[1]).toMatchObject({ inputTokens: 800, outputTokens: 40 });
  expect(rows[1].latencyMs).toBe(5);
  expect(rows[6]).toMatchObject({ inputTokens: 0, outputTokens: 0 });
  // Six answered calls at $0.0001, plus 12,000 in and 4,000 out for the timeout.
  expect((await today()).totals!.nanoUSD / 1e9).toBeCloseTo(0.0006 + 0.0032, 9);
  // One visitor, one hash, and no way back to the token or the conversation.
  expect(new Set(rows.map((r) => r.session)).size).toBe(1);
  expect(JSON.stringify(rows)).not.toMatch(
    new RegExp(`${token}|Maya|schedule|test-only`),
  );
});

test("logs calls our own budget refused as limited, at no cost", async () => {
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  vi.stubEnv("INTRO_DAILY_AI_CALLS", "0");
  const secret = "test-secret-for-the-demo-server";
  vi.stubEnv("INTRO_SERVER_SECRET", secret);
  const { t } = setup();
  await knowTitles(t);
  const from = { secret, token: crypto.randomUUID(), employee: "Nina" };
  const settle = async () => {
    await vi.advanceTimersByTimeAsync(50);
    await t.finishInProgressScheduledFunctions();
  };
  const command = (op: string, extra = {}) =>
    t.mutation(api.intros.command, { ...from, person: "maya", op, ...extra });
  const ask = () =>
    t.action(api.drafting.ask, {
      ...from,
      focus: "maya",
      recent: [],
      message: "Why Maya?",
    });
  await t.action(api.provider.connect, from);
  await settle();
  await ask();
  await command("jump");
  await settle();
  await command("inbound", { event: "a", text: "Can we schedule a call?" });
  await settle();
  // With the model switched off there is no call to refuse.
  vi.stubEnv("MODEL_ENABLED", "false");
  await ask();

  const rows = await t.run((ctx) => ctx.db.query("modelCalls").take(20));
  expect(rows.map((r) => r.feature)).toEqual([
    "intro",
    "chat",
    "intro",
    "reply",
  ]);
  for (const row of rows)
    expect(row).toMatchObject({ outcome: "limited", nanoUSD: 0 });
  expect(send).not.toHaveBeenCalled();
});

test("the kill switch logs nothing, because no call was made", async () => {
  const { log, today } = setup();
  await log({ error: "disabled" });
  expect(await today()).toMatchObject({ totals: null, failures: [] });
});

test("a failed write never reaches the visitor", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const ctx = { runMutation: vi.fn().mockRejectedValue(Error("offline")) };
  await expect(recordUsage(ctx, call)).resolves.toBeUndefined();
  expect(warn).toHaveBeenCalledOnce();
});

test("stays closed without the right password", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const { t } = setup();
  const open = (attempt: string) =>
    t.mutation(api.usage.today, { password: attempt, day });
  expect(await open(password)).not.toBeNull();
  expect(await open("correct-horse-batterz")).toBeNull();
  // Gateway mode checks who is calling elsewhere. This page has only the password.
  vi.stubEnv("INTRO_PROVIDER", "gateway");
  vi.stubEnv("INTRO_SERVER_SECRET", "test-secret-for-the-demo-server");
  await expect(open(password)).rejects.toThrow("Unauthorized");
  vi.stubEnv("INTRO_PROVIDER", undefined);
  vi.stubEnv("INTRO_SERVER_SECRET", undefined);
  vi.stubEnv("ADMIN_PASSWORD", "short");
  expect(await open("short")).toBeNull();
  vi.stubEnv("ADMIN_PASSWORD", undefined);
  expect(await open("")).toBeNull();
});
