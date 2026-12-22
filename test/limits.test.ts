import { convexTest } from "convex-test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { knowTitles } from "./titles";
import { api, internal } from "../convex/_generated/api";
import { generateJSON } from "../convex/model";
import type { Employee } from "../convex/team";
import { checkBotId } from "botid/server";
import { GET, POST } from "../src/routes/demo/+server";
import { load } from "../src/routes/admin/+page.server";

// The routes talk to the in-memory backend over the same client interface as production.
let t: ReturnType<typeof backend>;
const sent = vi.fn();
vi.mock("convex/browser", () => ({
  ConvexHttpClient: class {
    url = "http://convex.test";
    query = (fn: any, args: any) => {
      sent(args);
      return t.query(fn, args);
    };
    mutation = (fn: any, args: any) => t.mutation(fn, args);
    action = (fn: any, args: any) => {
      sent(args);
      return t.action(fn, args);
    };
  },
  ConvexClient: class {
    onUpdate = (fn: any, args: any, update: any, failed: any) => {
      sent(args);
      t.query(fn, args).then(update, failed);
      return () => {};
    };
    subscribeToConnectionState = () => () => {};
    close = () => {};
  },
}));
// These tests connect up to 60 visitors each. The full networks would take seconds to import.
vi.mock("../convex/world/network", () => ({ network: () => [] }));
vi.mock("../convex/model", async (original) => ({
  ...(await original<typeof import("../convex/model")>()),
  generateJSON: vi.fn(),
}));
vi.mock("botid/server", () => ({ checkBotId: vi.fn() }));

const modules = import.meta.glob([
  "../convex/**/*.ts",
  "!../convex/convex.config.ts",
]);
const secret = "test-secret-for-the-demo-server";
const model = vi.mocked(generateJSON);
function backend() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  return t;
}
beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 21, 10, 15));
  vi.stubEnv("INTRO_SERVER_SECRET", secret);
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  vi.stubEnv("INTRO_MODEL_URL", "http://model.test");
  const data = {
    intent: "answer",
    person: "",
    text: "From the model",
    drafts: ["What takes longest in your weekly update?"],
  };
  model.mockReset().mockResolvedValue({ ...data, data } as any);
  t = backend();
  await knowTitles(t);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

let count = 0;
function visitor(ip = `ip-${++count}`, employee: Employee = "Nina") {
  const token = "web:" + crypto.randomUUID();
  const from = { secret, ip, token, employee };
  return {
    connect: (demoClock = false) =>
      t.action(api.provider.connect, { ...from, demoClock }),
    ask: (message = "Why Maya?", recent: string[] = []) =>
      t.action(api.drafting.ask, { ...from, focus: "maya", recent, message }),
    command: (op: string, extra = {}) =>
      t.mutation(api.intros.command, { ...from, op, person: "maya", ...extra }),
    contacts: async (sales = false) =>
      (await t.query(api.intros.view, {
        secret,
        token,
        employee,
        sales,
      }))!.contacts,
  };
}
async function settle(ms = 100) {
  await vi.advanceTimersByTimeAsync(ms);
  await t.finishInProgressScheduledFunctions();
}
// Leaves room in the per-minute limits, which would otherwise hide the daily ones.
const minutes = (n: number) => vi.setSystemTime(Date.now() + n * 60000);
const limited = expect.objectContaining({
  data: expect.objectContaining({ kind: "RateLimited" }),
});

const token = "web:" + crypto.randomUUID();
const base = { token, employee: "Nina" };
const publicCalls = {
  "drafting.ask": (secret?: string) =>
    t.action(api.drafting.ask, {
      ...base,
      secret,
      focus: "",
      recent: [],
      message: "hi",
    }),
  "intros.command": (secret?: string) =>
    t.mutation(api.intros.command, { ...base, secret, op: "reset" }),
  "intros.view": (secret?: string) =>
    t.query(api.intros.view, { ...base, secret, sales: false }),
  "provider.connect": (secret?: string) =>
    t.action(api.provider.connect, { ...base, secret }),
  "sales.update": (secret?: string) =>
    t.mutation(api.sales.update, {
      ...base,
      secret,
      person: "maya",
      op: "won",
    }),
  "usage.today": (secret?: string) =>
    t.mutation(api.usage.today, {
      secret,
      password: "guess",
      day: "2026-12-21",
    }),
};
test("every public Convex function is covered by the secret test below", async () => {
  const names = [];
  for (const [path, load] of Object.entries(modules)) {
    const file = path.split("/").at(-1)!.replace(".ts", "");
    for (const [name, value] of Object.entries((await load()) as object))
      if (value?.isPublic) names.push(`${file}.${name}`);
  }
  expect(names.sort()).toEqual(Object.keys(publicCalls));
});
test.each(Object.entries(publicCalls))(
  "%s refuses callers without the server secret",
  async (_, call) => {
    for (const wrong of [undefined, "", secret.slice(1), secret + "x"])
      await expect(call(wrong)).rejects.toThrow("Unauthorized");
    // A hosted backend that was never given a secret must not be open.
    vi.stubEnv("INTRO_SERVER_SECRET", undefined);
    vi.stubEnv("CONVEX_CLOUD_URL", "https://happy-otter-123.convex.cloud");
    await expect(call()).rejects.toThrow("Set INTRO_SERVER_SECRET");
    expect(await t.run((ctx) => ctx.db.query("sessions").first())).toBeNull();
  },
);

test("a session that asks too quickly has to slow down, and others do not", async () => {
  const fast = visitor(),
    other = visitor();
  await fast.connect();
  await other.connect();
  for (let i = 0; i < 19; i++) await fast.ask();
  await expect(fast.ask()).rejects.toEqual(limited);
  await expect(
    fast.command("inbound", { text: "Can we schedule a demo?", event: "e" }),
  ).rejects.toEqual(limited);
  // Controls that never reach the model keep working.
  await fast.command("pause");
  expect(await other.ask()).toMatchObject({ text: "From the model" });
  minutes(1);
  expect(await fast.ask()).toMatchObject({ text: "From the model" });
});
test("the action limit stops new drafts, never a skip", async () => {
  const v = visitor();
  await v.connect();
  await settle();
  const contact = async (id: string) =>
    (await v.contacts()).find((c) => c.profile.id === id)!;
  // Skipping and undoing drafts the same two people over and over.
  for (let i = 0; i < 9; i++) {
    await v.command("skip");
    await v.command("unskip");
  }
  for (let i = 0; i < 5; i++) await v.command("share").catch(() => {});
  await expect(v.command("share")).rejects.toEqual(limited);
  await settle();
  const calls = model.mock.calls.length;
  await v.command("skip");
  await settle();
  expect(await contact("maya")).toMatchObject({ blocked: "Skipped" });
  expect((await contact("maya")).due).toBeUndefined();
  expect(await contact("jo")).toMatchObject({
    source: "template",
    drafting: false,
  });
  expect(model).toHaveBeenCalledTimes(calls);
  await expect(v.command("unskip")).rejects.toEqual(limited);
  await v.command("pause");
});
test("moving the demo clock counts against the action limit", async () => {
  const v = visitor();
  await v.connect(true);
  let moved = 0;
  // Every change of speed can bring the next event, and its drafts, closer.
  while (moved < 60 && (await speed(v, moved % 2 ? 1 : 60))) moved++;
  expect(moved).toBeLessThan(20);
  await expect(v.command("until", { text: "0" })).rejects.toEqual(limited);
  await expect(v.command("book")).rejects.toEqual(limited);
  await expect(v.command("remind")).rejects.toEqual(limited);
});
const speed = (v: ReturnType<typeof visitor>, value: number) =>
  v.command("speed", { text: String(value) }).then(
    () => true,
    (e) => {
      expect(e).toEqual(limited);
      return false;
    },
  );
test("four weeks at 60× write one draft while nobody opens it", async () => {
  const v = visitor();
  await v.connect(true);
  await settle();
  expect(model).toHaveBeenCalledTimes(1);
  // The clock drops back to 1× every morning, so someone has to keep pressing 60×.
  // One demo day is 24 real minutes.
  for (let i = 0; i < 28; i++) {
    expect(await speed(v, 60)).toBe(true);
    await settle(24 * 60000);
  }
  const mornings = await t.run((ctx) => ctx.db.query("posts").take(100));
  expect(mornings.length).toBeGreaterThan(15);
  expect(model).toHaveBeenCalledTimes(1);
});
test("new sessions do not reset a network's limits", async () => {
  let opened = 0;
  // What connect runs, minus the contacts: 300 full imports take minutes in memory.
  const open = async (ip: string) => {
    const token = "web:" + crypto.randomUUID();
    await t.mutation(internal.intros.importNetwork, {
      token,
      ip,
      employee: "Nina",
      account: token,
      remote: false,
      profiles: [],
    });
    opened++;
  };
  await expect(async () => {
    for (let i = 0; i < 100; i++) await open("shared");
  }).rejects.toEqual(limited);
  expect(opened).toBe(60);
  await open("elsewhere");
  await expect(async () => {
    for (let i = 0; i < 100; i++) {
      minutes(1);
      await Promise.all([1, 2, 3, 4, 5].map(() => open("shared")));
    }
  }).rejects.toEqual(limited);
  expect(opened).toBe(301);
});
test("a session gets templates and a notice after its AI calls run out", async () => {
  const guest = visitor();
  await guest.connect();
  // One of the 40 calls drafts the intro for Maya, who is next. Jo waits.
  await settle();
  expect(model).toHaveBeenCalledTimes(1);
  for (let i = 1; i < 40; i++) {
    minutes(1);
    expect((await guest.ask()).text).toBe("From the model");
  }
  expect(model).toHaveBeenCalledTimes(40);
  minutes(1);
  expect(await guest.ask()).toMatchObject({
    intent: "answer",
    text: expect.stringContaining("this session"),
  });
  expect(model).toHaveBeenCalledTimes(40);
  // The daily budget still has room for everyone else.
  const other = visitor();
  await other.connect();
  expect((await other.ask()).text).toBe("From the model");
});
test("plain commands work on a spent budget and use none of it", async () => {
  // Maya’s intro takes one call, which leaves one for chat.
  vi.stubEnv("INTRO_DAILY_AI_CALLS", "2");
  const guest = visitor();
  await guest.connect();
  await settle();
  const pause = { intent: "pause", person: "", text: "" };
  for (let i = 0; i < 5; i++) expect(await guest.ask("pause")).toEqual(pause);
  expect((await guest.ask()).text).toBe("From the model");
  expect((await guest.ask()).text).toContain("shared AI budget");
  expect(await guest.ask("pause")).toEqual(pause);
  expect(await guest.ask("skip Jo")).toMatchObject({
    intent: "skip",
    person: "Jo Morris",
  });
  expect(model).toHaveBeenCalledTimes(2);
});
test("plain commands still count toward the per-minute limits", async () => {
  const fast = visitor("one"),
    neighbor = visitor("one");
  await fast.connect();
  for (let i = 0; i < 19; i++) await fast.ask("pause");
  await expect(fast.ask("pause")).rejects.toEqual(limited);
  // A second session on the same network gets what is left of the shared 60.
  await neighbor.connect();
  for (let i = 0; i < 19; i++) await neighbor.ask("pause");
  const third = visitor("one");
  await third.connect();
  for (let i = 0; i < 19; i++) await third.ask("pause");
  const fourth = visitor("one");
  await expect(fourth.connect()).rejects.toEqual(limited);
});
test("a spent budget still gets answers from the queue, with one notice", async () => {
  vi.stubEnv("INTRO_DAILY_AI_CALLS", "0");
  const guest = visitor();
  await guest.connect();
  await settle();
  const { text } = await guest.ask();
  expect(text).toMatch(/^You worked with Maya.*shared AI budget is used up/);
  // The notice is still on screen, so the next answer doesn't repeat it.
  const next = await guest.ask("Why Jo?", ["Why Maya?", text]);
  expect(next.text).toMatch(/Jo/);
  expect(next.text).not.toContain("AI budget");
  expect(model).not.toHaveBeenCalled();
});
// TOPIC: Test for the AI budget (daily cap, cost control)
// WHY: Visitors ask at the same time, because a counter that races would overspend.
test("the daily ceiling holds across concurrent visitors and reopens at midnight UTC", async () => {
  vi.stubEnv("INTRO_DAILY_AI_CALLS", "4");
  const guests = [visitor(), visitor(), visitor()];
  await Promise.all(guests.map((g) => g.connect()));
  await settle();
  const answers = await Promise.all(guests.map((g) => g.ask()));
  expect(model).toHaveBeenCalledTimes(4);
  expect(answers.filter((a) => a.text === "From the model")).toHaveLength(1);
  const late = visitor();
  await late.connect();
  await settle();
  const [maya] = await late.contacts();
  expect(maya).toMatchObject({
    source: "template",
    status: "Preview ready",
    notice: expect.stringContaining("midnight UTC"),
  });
  expect(maya.opener).toMatch(/maya/i);
  // The rest of the demo runs on templates, including replies.
  await late.command("previewed", { text: maya.opener });
  await late.command("jump");
  for (const ms of [100, 22000, 100]) await settle(ms);
  const [replied] = (await late.contacts()).filter((c) => c.revision);
  expect(replied.choices).toHaveLength(3);
  expect(replied.notice).toContain("midnight UTC");
  expect(model).toHaveBeenCalledTimes(4);
  vi.setSystemTime(Date.UTC(2026, 11, 22, 0, 0, 1));
  expect((await late.ask()).text).toBe("From the model");
});
test.each([
  ["INTRO_DAILY_AI_CALLS", "0", "shared AI budget"],
  ["INTRO_DAILY_AI_CALLS", "", "shared AI budget"],
  ["INTRO_DAILY_AI_CALLS", "lots", "shared AI budget"],
  ["MODEL_ENABLED", "false", "switched off"],
  ["MODEL_ENABLED", "TRUE", "switched off"],
])("%s=%s makes no model calls", async (name, value, notice) => {
  vi.stubEnv(name, value);
  const guest = visitor();
  await guest.connect();
  expect((await guest.ask()).text).toContain(notice);
  await settle();
  expect(model).not.toHaveBeenCalled();
});

test("a call the shared budget refuses doesn't count against the session", async () => {
  vi.stubEnv("INTRO_DAILY_AI_CALLS", "0");
  const guest = visitor();
  await guest.connect();
  for (let i = 0; i < 45; i++) {
    minutes(1);
    await guest.ask();
  }
  vi.stubEnv("INTRO_DAILY_AI_CALLS", "100");
  expect((await guest.ask()).text).toBe("From the model");
});

test.each([
  ["2", 1],
  ["1", 0],
])(
  "with a daily budget of %s calls, booking a demo makes %i for the handoff",
  async (budget, calls) => {
    vi.stubEnv("INTRO_DAILY_AI_CALLS", budget);
    const guest = visitor();
    await guest.connect();
    await settle();
    // Maya’s intro.
    expect(model).toHaveBeenCalledTimes(1);
    const usage = { inputTokens: 700, outputTokens: 90 };
    const brief = {
      who: "Runs a paid media agency in London.",
      connection: "Worked with Nina at Brightside.",
      cares: "Keeping their own template.",
      opener: "Hi Maya, what has to stay in your template?",
    };
    model.mockReset().mockResolvedValue({ data: brief, usage, error: null });
    // Go straight to Maya having Sam's link, so no reply drafts use the budget.
    await t.run(async (ctx) => {
      const maya = (await ctx.db.query("referrals").take(10)).find(
        (r) => r.profile.id === "maya",
      )!;
      await ctx.db.patch("referrals", maya._id, {
        revision: 1,
        linkSent: true,
      });
    });
    await guest.command("book");
    await settle();
    expect(model).toHaveBeenCalledTimes(calls);
    const [maya] = await guest.contacts(true);
    expect(maya).toMatchObject({
      stage: "Booked",
      briefing: false,
      briefed: !!calls,
      brief: calls ? brief : { who: expect.stringContaining("18 employees") },
    });
  },
);

test("a model call that fails still counts", async () => {
  vi.stubEnv("INTRO_DAILY_AI_CALLS", "2");
  const guest = visitor();
  await guest.connect();
  await settle();
  model.mockRejectedValueOnce(Error("timeout"));
  await guest.ask().catch(() => {});
  expect((await guest.ask()).text).toContain("shared AI budget");
  expect(model).toHaveBeenCalledTimes(2);
});

async function post(
  body: object,
  { address = "203.0.113.7", session = "web:" + crypto.randomUUID() } = {},
) {
  const event = {
    cookies: { get: () => session, set: () => {} },
    request: new Request("https://demo.test/demo", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ employee: "Nina", ...body }),
    }),
    url: new URL("https://demo.test/demo"),
    getClientAddress: () => address,
  };
  return POST(event as unknown as Parameters<typeof POST>[0]);
}
async function get(address: string, cookie?: string, accept = "*/*") {
  const set = vi.fn();
  const response = await GET({
    cookies: { get: () => cookie, set },
    request: { headers: new Headers({ accept }) },
    url: new URL("https://demo.test/demo"),
    getClientAddress: () => address,
  } as unknown as Parameters<typeof GET>[0]);
  return { response, set };
}
async function poll(address: string, cookie?: string) {
  const { response, set } = await get(address, cookie);
  return { status: response.status, body: await response.json(), set };
}
test("a new or forged session is replaced before it reaches Convex", async () => {
  for (const cookie of [undefined, "", "slack:" + crypto.randomUUID()]) {
    sent.mockClear();
    const { status, set } = await poll("192.0.2.1", cookie);
    expect(status).toBe(200);
    const [name, token, options] = set.mock.calls[0];
    expect(name).toBe("intro-clock");
    expect(token).toMatch(/^web:/);
    expect(options).toMatchObject({ httpOnly: true });
    expect(sent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ token }),
    );
  }
});
test("a Convex outage answers 503, which sends a first visit offline", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const session = "web:" + crypto.randomUUID();
  const down = vi.fn().mockRejectedValue(Error("usage limit exceeded"));
  t = { query: down, mutation: down, action: down } as any;
  const unavailable = expect.objectContaining({ status: 503 });
  for (const cookie of [undefined, session])
    await expect(poll("192.0.2.5", cookie)).rejects.toEqual(unavailable);
  for (const op of ["connect", "pause", "reset"])
    await expect(post({ op }, { session })).rejects.toEqual(unavailable);
  const ask = { op: "ask", focus: "", message: "Why Maya?", recent: [] };
  await expect(post(ask, { session })).rejects.toEqual(unavailable);
  expect(down).toHaveBeenCalledTimes(6);
  // One noisy client is told to slow down, even while Convex is unreachable.
  for (let i = 2; i < 240; i++) await poll("192.0.2.5").catch(() => {});
  expect((await poll("192.0.2.5")).status).toBe(429);
  log.mockRestore();
});
test("the page keeps loading after the AI budget runs out", async () => {
  vi.stubEnv("INTRO_DAILY_AI_CALLS", "0");
  const session = "web:" + crypto.randomUUID();
  await post({ op: "connect" }, { session });
  await settle();
  const { status, body } = await poll("192.0.2.6", session);
  expect(status).toBe(200);
  expect(body.contacts[0]).toMatchObject({
    source: "template",
    notice: expect.stringContaining("shared AI budget"),
  });
  expect(model).not.toHaveBeenCalled();
});
test("a script polling /demo is refused before it reaches Convex", async () => {
  const cookie = "web:" + crypto.randomUUID();
  sent.mockClear();
  for (let i = 0; i < 240; i++)
    expect((await poll("192.0.2.2", cookie)).status).toBe(200);
  const { status, body } = await poll("192.0.2.2", cookie);
  expect(status).toBe(429);
  expect(body.message).toContain("Try again in 1 second");
  expect(sent).toHaveBeenCalledTimes(240);
  expect((await poll("192.0.2.3", cookie)).status).toBe(200);
});
test("live updates reach a hosted Convex, stay on the server and share the request limit", async () => {
  const token = "web:" + crypto.randomUUID();
  await post({ op: "connect" }, { session: token });
  sent.mockClear();
  const stream = () => get("192.0.2.7", token, "text/event-stream");
  const reader = (await stream()).response.body!.getReader();
  const text = new TextDecoder().decode((await reader.read()).value);
  await reader.cancel();
  expect(text).toMatch(/^event: view\n/);
  expect(text).toContain("Maya Chen");
  expect(text).not.toContain(token);
  expect(text).not.toContain(secret);
  expect(sent).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ token, secret }),
  );
  for (let i = 1; i < 240; i++) await poll("192.0.2.7", token);
  const { response } = await stream();
  expect(response.status).toBe(429);
  expect(sent).toHaveBeenCalledTimes(240);
});
test(
  "a slow script runs out of requests for the day",
  { timeout: 20000 },
  async () => {
    let served = 0;
    for (let i = 0; i < 15 * 240; i++) {
      if (i % 240 === 0) minutes(1);
      if ((await poll("192.0.2.4")).status === 200) served++;
    }
    expect(served).toBe(3000);
    vi.setSystemTime(Date.UTC(2026, 11, 22, 0, 0, 1));
    expect((await poll("192.0.2.4")).status).toBe(200);
  },
);
// TOPIC: Test for the bot check (BotID, fails closed)
// WHY: Covers a bot, an outage and an unclear answer. Only a clear yes gets in.
test("bots never reach Convex, and a failed check counts as a bot", async () => {
  vi.stubEnv("VITE_BOTID", "true");
  const check = vi.mocked(checkBotId);
  const sessions = () => t.run((ctx) => ctx.db.query("sessions").take(10));
  const refused = expect.objectContaining({ status: 403 });
  check.mockResolvedValueOnce({ isBot: true } as never);
  await expect(post({ op: "connect" })).rejects.toEqual(refused);
  vi.spyOn(console, "error").mockImplementationOnce(() => {});
  check.mockRejectedValueOnce(Error("offline"));
  await expect(post({ op: "connect" })).rejects.toEqual(refused);
  check.mockResolvedValueOnce({ error: "unavailable" } as never);
  await expect(post({ op: "connect" })).rejects.toEqual(refused);
  expect(await sessions()).toEqual([]);
  check.mockResolvedValueOnce({ isBot: false } as never);
  expect((await post({ op: "connect" })).status).toBe(200);
  expect(await sessions()).toHaveLength(1);
});
test("the route groups one IPv6 network, hides addresses and explains the limit", async () => {
  sent.mockClear();
  const connect = (address: string) => post({ op: "connect" }, { address });
  for (let i = 0; i < 60; i++)
    expect((await connect(`2001:db8:0:1::${i.toString(16)}`)).status).toBe(200);
  const response = await connect("2001:db8::1:ffff:0:0:1");
  expect(response.status).toBe(429);
  expect(response.headers.get("retry-after")).toBe("2");
  expect((await response.json()).message).toContain("Try again in 2 seconds");
  expect((await connect("2001:db8:0:2::1")).status).toBe(200);
  expect((await connect("198.51.100.4")).status).toBe(200);
  expect(sent).toHaveBeenCalledWith(
    expect.objectContaining({ ip: expect.stringMatching(/^[0-9a-f]{64}$/) }),
  );
  expect(JSON.stringify(sent.mock.calls)).not.toMatch(/2001:db8|198\.51/);
});
test("asking over the limit answers 429 instead of failing", async () => {
  const session = "web:" + crypto.randomUUID();
  await post({ op: "connect" }, { session });
  const ask = () =>
    post(
      { op: "ask", focus: "", message: "Why Maya?", recent: [] },
      { session },
    );
  for (let i = 0; i < 19; i++) expect((await ask()).status).toBe(200);
  expect((await ask()).status).toBe(429);
});
test("/admin stops a network that guesses passwords, but not the admin elsewhere", async () => {
  const password = "correct-horse-battery";
  vi.stubEnv("ADMIN_PASSWORD", password);
  const setHeaders = vi.fn();
  const open = (attempt: string, address: string) =>
    load({
      request: new Request("https://demo.test/admin", {
        headers: { authorization: "Basic " + btoa("admin:" + attempt) },
      }),
      setHeaders,
      getClientAddress: () => address,
    } as unknown as Parameters<typeof load>[0]);
  const status = (status: number) => expect.objectContaining({ status });
  const guesser = "198.51.100.20";
  // Signing in never uses up attempts.
  for (let i = 0; i < 10; i++)
    expect(await open(password, guesser)).toMatchObject({ failures: [] });
  // Guesses sent at the same time can't slip past the count.
  const guesses = await Promise.allSettled(
    Array.from({ length: 12 }, (_, i) => open("guess-" + i, guesser)),
  );
  const refused = guesses.map(
    (g) => (g as PromiseRejectedResult).reason.status,
  );
  expect(refused.filter((code) => code === 401)).toHaveLength(5);
  expect(refused.filter((code) => code === 429)).toHaveLength(7);
  expect(setHeaders).toHaveBeenCalledWith({ "retry-after": "180" });
  await expect(open(password, guesser)).rejects.toEqual(status(429));
  expect(await open(password, "198.51.100.21")).toMatchObject({ failures: [] });
  minutes(4);
  expect(await open(password, guesser)).toMatchObject({ failures: [] });
});
