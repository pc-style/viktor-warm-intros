import { DatabaseSync } from "node:sqlite";
import { convexTest } from "convex-test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { afterEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { bridge } from "../slack/bridge";
import type { ChatPostMessageArguments } from "@slack/web-api";
import type { SectionBlock, ActionsBlock, Button } from "@slack/types";
const modules = import.meta.glob("../convex/**/*.ts");
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
test("Slack rewrites stay in their thread, require review and expire after a manual edit", async () => {
  vi.useFakeTimers();
  // Convex refuses the worker's calls unless each one carries the secret.
  vi.stubEnv("INTRO_SERVER_SECRET", "test-secret-for-the-slack-worker");
  const db = new DatabaseSync(":memory:");
  const chat = {
    postMessage: vi.fn(async (_m: ChatPostMessageArguments) => ({
      ok: true,
      ts: "123.456",
    })),
  };
  const views = { open: vi.fn() };
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  const bot = bridge(db, "team", t, { chat, views });
  await bot.handle("employee1", "connect");
  await bot.handle("employee2", "connect");
  await bot.sync();
  const jo = await t.run(async (ctx) => {
    const rows = await ctx.db.query("referrals").collect();
    const id = rows.find((row) => row.profile.id === "jo")!._id;
    await ctx.db.patch("referrals", id, { drafting: true });
    return id;
  });
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  const draft = "hey Maya! what made the cut on Friday?";
  const send = vi.fn(async (_url: string, _opts: RequestInit) =>
    Response.json({
      stop_reason: "end_turn",
      content: [
        {
          type: "text",
          text: JSON.stringify({
            intent: "rewrite",
            person: "Maya Chen",
            text: draft,
          }),
        },
      ],
      usage: { input_tokens: 800, output_tokens: 40 },
    }),
  );
  vi.stubGlobal("fetch", async (url: string, opts: RequestInit) => {
    await t.run((ctx) => ctx.db.patch("referrals", jo, { drafting: false }));
    return send(url, opts);
  });
  const ask = (user: string, text: string) =>
    bot.handle(user, "message", "[]", "", text, "123.456");
  await ask("employee1", "take out the pitch");
  const proposed = chat.postMessage.mock.calls.at(-1)![0];
  expect(proposed).toMatchObject({
    thread_ts: "123.456",
    text: expect.stringContaining(draft),
  });
  if (!("blocks" in proposed)) throw Error("missing review button");
  const value = (
    (proposed.blocks!.at(-1) as ActionsBlock).elements[0] as Button
  ).value!;
  await ask("employee1", "shorter please");
  await ask("employee2", "who's this?");
  const inputs = send.mock.calls.map(([, opts]) => {
    return JSON.parse(
      JSON.parse(String(opts.body)).messages[0].content[0].text,
    );
  });
  expect(inputs[0].focus).toBe("Maya Chen");
  expect(inputs[1].recent).toEqual([
    "take out the pitch",
    `[draft you proposed for Maya Chen] ${draft}`,
  ]);
  expect(inputs[2].recent).toEqual([]);
  expect(JSON.stringify(inputs)).not.toMatch(/employee1|slack:|123\.456/);
  await bot.handle("employee1", "edit", value, "trigger");
  expect(views.open.mock.calls[0][0].view.blocks[0].element.initial_value).toBe(
    draft,
  );
  await bot.handle("employee1", "save", value, "", "hey Maya! how are you?");
  await bot.handle("employee1", "edit", value, "trigger");
  expect(views.open).toHaveBeenCalledTimes(1);
  expect(chat.postMessage.mock.calls.at(-1)![0]).toMatchObject({
    text: expect.stringContaining("out of date"),
  });
  expect(await t.run((ctx) => ctx.db.query("ledger").take(1))).toEqual([]);
  db.close();
});
test("Slack answers from the queue when Convex never returns a chat reply", async () => {
  vi.useFakeTimers();
  const db = new DatabaseSync(":memory:");
  const chat = {
    postMessage: vi.fn(async (_m: ChatPostMessageArguments) => ({ ok: true })),
  };
  const t = convexTest(schema, modules);
  const bot = bridge(db, "team", t, { chat, views: { open: vi.fn() } });
  await bot.handle("U1", "connect");
  vi.spyOn(t, "action").mockReturnValue(new Promise(() => {}));
  const count = chat.postMessage.mock.calls.length;
  const answer = bot.handle("U1", "message", "[]", "", "why Maya?");
  await vi.advanceTimersByTimeAsync(24000);
  expect(chat.postMessage).toHaveBeenCalledTimes(count);
  await vi.advanceTimersByTimeAsync(1000);
  await answer;
  expect(chat.postMessage.mock.calls.at(-1)![0]).toMatchObject({
    text: expect.stringContaining("Maya Chen: "),
  });
  db.close();
});
test("Slack delivery gates automatic sends, binds approvals to the employee, and keeps private referrals out of Sales", async () => {
  vi.useFakeTimers();
  const t = convexTest(schema, modules);
  const db = new DatabaseSync(":memory:");
  const chat = {
    postMessage: vi.fn(async (_m: ChatPostMessageArguments) => ({ ok: true })),
  };
  const views = { open: vi.fn() };
  const bot = bridge(db, "T1", t, { chat, views }, ["sales"]);
  const messages = (user: string) =>
    chat.postMessage.mock.calls
      .map(([m]) => {
        if (!("blocks" in m) || !("text" in m))
          throw Error("Expected a Slack block message with fallback text");
        return m;
      })
      .filter((m) => m.channel === user);
  const advance = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    await t.finishInProgressScheduledFunctions();
    await vi.advanceTimersByTimeAsync(10);
    await t.finishInProgressScheduledFunctions();
  };
  const ledger = () => t.run((ctx) => ctx.db.query("ledger").take(10));
  await bot.handle("U1", "connect");
  chat.postMessage.mockRejectedValueOnce(Error("Slack offline"));
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  await bot.sync();
  expect(warn).toHaveBeenCalledOnce();
  await advance(1000000);
  expect(await ledger()).toHaveLength(0);
  await bot.sync();
  const preview = messages("U1").at(-1)!;
  expect(preview.text).toContain("Maya Chen");
  expect(JSON.stringify(preview.blocks)).toContain(
    "Why Maya: Worked together for 20 months.",
  );
  await bot.handle("U1", "message", "[]", undefined, "status");
  expect(messages("U1").at(-1)?.text).toMatch(
    /Maya Chen: Scheduled in 1[56] min\nJo Morris: Queued/,
  );
  const edit = (preview.blocks!.at(-1) as ActionsBlock).elements.find(
    (b) => b.action_id === "intro_edit",
  ) as Button;
  await bot.handle("U1", "edit", edit.value, "trigger");
  expect(views.open.mock.calls[0][0].view.submit.text).toBe("Save draft");
  await bot.handle("U1", "why", "[]", "trigger");
  const why = JSON.stringify(views.open.mock.calls[1][0].view.blocks);
  expect(why).toMatch(/Maya Chen.*97\/100.*Jo Morris.*52\/100.*Ruled out/);
  expect(why).toContain("Oliver Grant: Metric is already a customer.");
  await bot.handle(
    "U1",
    "save",
    edit.value,
    undefined,
    "Hey Maya! How are Fridays?",
  );
  await bot.sync();
  await bot.handle("U1", "message", "[]", undefined, "fast forward Maya");
  await advance(100);
  expect((await ledger())[0].body).toBe("Hey Maya! How are Fridays?");
  await advance(23000);
  await bot.sync();
  const options = messages("U1")
    .flatMap((m) => m.blocks as SectionBlock[])
    .filter((b) => b.accessory);
  expect(options).toHaveLength(3);
  const { value } = options[1].accessory as Button;
  await bot.handle("U2", "connect");
  await bot.handle("U2", "send1", value);
  expect(messages("U2").at(-1)?.text).toContain("out of date");
  await bot.handle("sales", "message", "[]", undefined, "inbox");
  expect(messages("sales").at(-1)?.text).toContain("Maya Chen");
  await bot.handle("U1", "private", value);
  await bot.handle("sales", "message", "[]", undefined, "inbox");
  expect(messages("sales").at(-1)?.text).toContain("No shared");
  await bot.handle("U1", "send1", value);
  await advance(100);
  const privacy = async () => {
    await bot.handle("U1", "message", "[]", undefined, "show Maya");
    return (messages("U1").at(-1)!.blocks!.at(-1) as ActionsBlock)
      .elements?.[0] as Button | undefined;
  };
  const share = await privacy();
  expect(share).toMatchObject({ action_id: "intro_share" });
  expect(share).not.toHaveProperty("confirm");
  await bot.handle("U1", "share", share!.value);
  // Sam's link is out, so Slack asks before hiding the thread.
  const hide = await privacy();
  expect(hide?.confirm?.text.text).toBe(
    "Sam needs this thread for the call. Hide it anyway?",
  );
  await advance(39000);
  await bot.sync();
  expect((await ledger())[1].body).toBe(options[1].text!.text);
  expect(messages("U1").at(-1)?.text).toContain("booked");
  expect(await privacy()).toBeUndefined();
  await bot.handle("U1", "private", hide!.value);
  expect(messages("U1").at(-1)?.text).toContain("can’t hide");
  await bot.handle("sales", "message", "[]", undefined, "inbox");
  expect(messages("sales").at(-1)?.text).toContain("Maya Chen");
  const count = chat.postMessage.mock.calls.length;
  await bridge(db, "T1", t, { chat, views }).sync();
  expect(chat.postMessage).toHaveBeenCalledTimes(count);
  expect(JSON.stringify(chat.postMessage.mock.calls)).not.toContain("slack:");
  db.close();
});
test("a skip and a pause can be undone from Slack", async () => {
  vi.useFakeTimers();
  const db = new DatabaseSync(":memory:");
  const chat = {
    postMessage: vi.fn(async (_m: ChatPostMessageArguments) => ({ ok: true })),
  };
  const t = convexTest(schema, modules);
  const bot = bridge(db, "T1", t, { chat, views: { open: vi.fn() } });
  const say = (text: string) => bot.handle("U1", "message", "[]", "", text);
  const last = () =>
    chat.postMessage.mock.calls.at(-1)![0] as {
      text: string;
      blocks: ActionsBlock[];
    };
  const press = async (label: string) => {
    const { blocks } = last();
    const button = (blocks.at(-1)!.elements as Button[]).find(
      (b) => b.text.text === label,
    )!;
    await bot.handle("U1", button.action_id!.slice(6), button.value);
  };
  const status = async () => {
    await say("status");
    return last().text;
  };
  await bot.handle("U1", "connect");
  await bot.sync();
  await say("skip Maya");
  expect(await status()).toContain("Maya Chen: Skipped");
  await say("skip Jo");
  await press("Undo");
  const both = await status();
  expect(both).toContain("Maya Chen: Skipped");
  expect(both).toMatch(/Jo Morris: (?!Skipped)/);
  await say("undo");
  await press("Undo skip");
  expect(await status()).toMatch(/Maya Chen: Preview ready\nJo Morris: Queued/);
  await say("pause");
  await say("start sending again");
  await press("Resume intros");
  expect(await status()).toContain("Nina · Connected");
  db.close();
});
