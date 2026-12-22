import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { knowTitles } from "./titles";
import { api, internal } from "../convex/_generated/api";
import { replies, calendar, select } from "../convex/targeting";
import { locate } from "../src/lib/Guide.svelte";
test("suppression beats a stronger duplicate within one import", () => {
  const profile = {
    id: "duplicate",
    name: "Example",
    role: "Founder",
    company: "Example",
    employee: "Leo",
    workedTogether: true,
    facts: { task: "briefs", example: "draft briefs" },
  };
  const rows = select([
    profile,
    { ...profile, workedTogether: false, suppression: "Opted out" },
  ]);
  expect(rows).toHaveLength(1);
  expect(rows[0].blocked).toBe("Opted out");
});
test.each([
  "Can we schedule a demo?",
  "Can we schedule a call?",
  "Just send me the link",
  "Yes, please send your calendar",
  "I'd love a demo",
])("direct handoff: %s", (text) => {
  const choices = replies(text, false, "Nina");
  expect(choices).toHaveLength(3);
  for (const reply of choices) {
    expect(reply).toContain(calendar);
    expect(reply).not.toContain("?");
  }
});
test.each([
  "I'll pass",
  "I’ll pass",
  "Please stop.",
  "Please stop, thanks.",
  "No, thanks!",
  "Do not contact me again",
  "Not interested, please stop sending links",
])("no further outreach: %s", (text) => {
  expect(replies(text, false, "Leo")).toEqual([]);
});
test.each([
  "Can you show me an example here?",
  "Can you send me a sample?",
  "Don't book a call",
  "Just send the link to the docs",
  "Can we schedule a demo later? Not ready yet.",
  "Please stop by tomorrow",
])("no calendar: %s", (text) => {
  const choices = replies(text, false, "Alex");
  expect(choices).toHaveLength(3);
  expect(choices.join(" ")).not.toContain(calendar);
});
const modules = import.meta.glob("../convex/**/*.ts");
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
// Only the parts of an Anthropic Messages reply that the app reads.
const claude = (value: unknown) =>
  Response.json({
    stop_reason: "end_turn",
    content: [{ type: "text", text: JSON.stringify(value) }],
    usage: { input_tokens: 800, output_tokens: 40 },
  });
async function setup(prefix = "") {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 21, 10, 15));
  const t = convexTest(schema, modules),
    token = prefix + crypto.randomUUID();
  const cmd = (
    op: string,
    extra: { employee?: "Nina" | "Leo" | "Alex"; [key: string]: unknown } = {},
  ) =>
    op === "connect"
      ? t.action(api.provider.connect, {
          token,
          employee: extra.employee ?? "Nina",
        })
      : t.mutation(api.intros.command, {
          token,
          op,
          employee: "Nina",
          person: "maya",
          ...extra,
        });
  const view = async (
    sales = false,
    employee: "Nina" | "Leo" | "Alex" = "Nina",
  ) => (await t.query(api.intros.view, { token, sales, employee }))!.contacts;
  const advance = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    await t.finishInProgressScheduledFunctions();
    await vi.advanceTimersByTimeAsync(1);
    await t.finishInProgressScheduledFunctions();
  };
  const ledger = () => t.run((ctx) => ctx.db.query("ledger").take(10));
  await knowTitles(t);
  await Promise.all([cmd("connect"), cmd("connect")]);
  return { t, token, cmd, view, advance, ledger };
}
// TOPIC: Test for no double sends (duplicate, race condition, lost receipt)
// WHY: Two sends race and the receipt is lost. The ledger must still hold one message.
test("the stronger connection wins, one provider receipt survives concurrent claims and reconciliation", async () => {
  const { t, view, cmd, advance, ledger } = await setup();
  const [maya] = await view();
  expect(maya.profile.name).toBe("Maya Chen");
  expect(maya.profile.employee).toBe("Nina");
  await advance(899998);
  expect(await ledger()).toHaveLength(0);
  await cmd("timeout");
  await Promise.all(
    [1, 2].map(() => t.mutation(internal.intros.dispatch, { ref: maya._id })),
  );
  await advance(10);
  expect(await ledger()).toHaveLength(1);
  expect((await view()).find((x) => x._id === maya._id)?.pending).toBe(
    "uncertain",
  );
  await cmd("check");
  await advance(100);
  await advance(30000);
  expect(await ledger()).toHaveLength(1);
  expect((await view(true))[0].history.map((m) => m.incoming)).toEqual([
    false,
    true,
  ]);
});
test("the guide follows an intro from preview to the sales inbox", async () => {
  const { view, cmd, advance } = await setup();
  let seen = "";
  const stop = async (page = "dm", person = "maya") =>
    locate({
      connected: true,
      page,
      paused: false,
      contact: (await view(page === "sales")).find(
        (c) => c.profile.id === person,
      ),
      seen,
    });
  expect(await stop()).toBe("preview");
  seen = (await view())[0]._id;
  expect(await stop()).toBe("veto");
  await cmd("jump");
  await advance(10);
  expect(await stop()).toBe("wait");
  expect(await stop("sales")).toBe("early");
  await cmd("advance", { revision: 1 });
  // Nothing to point at while Maya types.
  expect(await stop()).toBeUndefined();
  await advance(1510);
  expect(await stop()).toBe("approve");
  const maya = (await view()).find((c) => c.profile.id === "maya")!;
  await cmd("approve", { revision: 2, text: maya.choices[0] });
  await advance(10);
  expect(await stop()).toBe("book");
  await cmd("book");
  expect(await stop()).toBe("handoff");
  expect(await stop("sales")).toBe("inbox");
  await cmd("skip", { person: "jo" });
  expect(await stop("dm", "jo")).toBe("over");
  // Every page of Viktor's own app has its own line, not "open the DM".
  for (const page of ["chat", "job", "settings", "activity"])
    expect(await stop(page)).toBe(page);
});
test("the guide doesn't promise a reply from Ben", async () => {
  const { view, cmd, advance } = await setup();
  const alex = { employee: "Alex" as const, person: "ben" };
  await cmd("connect", alex);
  const stop = async () =>
    locate({
      connected: true,
      page: "dm",
      paused: false,
      contact: (await view(false, "Alex")).find((c) => c.profile.id === "ben"),
      seen: "",
    });
  await cmd("jump", alex);
  await advance(10);
  expect(await stop()).toBe("quiet");
  // Demo controls can still make him answer.
  await cmd("inbound", { ...alex, text: "Can we book a demo?", event: "1" });
  expect(await stop()).toBe("approve");
});
test("Slack previews the first ready intro without waiting for the rest or resetting its deadline", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  const { cmd, t, view } = await setup("slack:");
  const [maya, jo] = await view();
  await t.mutation(internal.intros.saveDrafts, {
    ref: maya._id,
    revision: 0,
    drafts: ["hey Maya!"],
  });
  expect((await view())[0].awaitingPreview).toBe(true);
  await cmd("previewed", { text: "hey Maya!" });
  const due = (await view())[0].due;
  expect(due).toBeGreaterThanOrEqual(Date.now() + 900000);
  await t.mutation(internal.intros.saveDrafts, {
    ref: jo._id,
    revision: 0,
    drafts: ["hey Jo!"],
  });
  expect((await view())[0]).toMatchObject({ due, awaitingPreview: false });
  expect((await view())[1].status).toBe("Queued");
});
test.each(["slack:", "web:"])(
  "%s requires a delivered preview and a fresh window after edits, then the prospect responds and books without a manual event",
  async (prefix) => {
    const { cmd, advance, view, ledger } = await setup(prefix);
    const maya = (await view())[0];
    expect(maya.awaitingPreview).toBe(true);
    await advance(3600000);
    expect(await ledger()).toHaveLength(0);
    await cmd("previewed", { text: maya.opener });
    await advance(600000);
    await cmd("edit", {
      revision: 0,
      original: maya.opener,
      text: "Hey Maya, still doing those reports?",
    });
    await expect(cmd("previewed", { text: maya.opener })).rejects.toThrow();
    await cmd("previewed", { text: "Hey Maya, still doing those reports?" });
    await expect(
      cmd("edit", { revision: 0, original: maya.opener, text: "stale draft" }),
    ).rejects.toThrow();
    await advance(899990);
    expect(await ledger()).toHaveLength(0);
    await advance(50);
    expect((await ledger())[0].body).toBe(
      "Hey Maya, still doing those reports?",
    );
    await advance(22010);
    const [row] = await view(true);
    expect(row.choices).toHaveLength(3);
    expect(row.history.at(-1)?.body).toContain("template");
    await advance(60000);
    expect(await ledger()).toHaveLength(1);
    await cmd("approve", { text: row.choices[0], revision: row.revision });
    await advance(50);
    await advance(38010);
    expect((await view(true))[0].booked).toBe(true);
    expect(await ledger()).toHaveLength(2);
  },
);
test("a newer refusal cancels an autonomous reply", async () => {
  const { cmd, advance, view } = await setup();
  await advance(900050);
  await cmd("inbound", { event: "stop", text: "No thanks" });
  await advance(60000);
  expect((await view(true))[0].history).toHaveLength(2);
  expect((await view(true))[0].choices).toEqual([]);
});
test("a late receipt cannot reopen a conversation the employee stopped", async () => {
  const { cmd, advance, ledger, view } = await setup();
  await cmd("timeout");
  await advance(10);
  await cmd("stop", { revision: 0 });
  await advance(30010);
  const r = (await view()).find((c) => c.profile.id === "maya")!;
  expect(r.history).toHaveLength(1);
  expect(r.status).toBe("Outreach stopped");
  expect(r.pending).toBeNull();
  expect(await ledger()).toHaveLength(1);
  expect(await view(true)).toMatchObject([
    { status: "Outreach stopped", choices: [], history: r.history },
  ]);
});
test("an unanswered handoff prompts only the employee, then tracks booking and credit", async () => {
  const { cmd, advance, view, ledger } = await setup();
  await advance(900010);
  await cmd("inbound", { text: "Can we book a demo?", event: "ask" });
  await advance(4 * 3600000 - 10);
  expect((await view(true))[0].reminder).toBe(false);
  await advance(20);
  expect((await view(true))[0].reminder).toBe(true);
  expect(await ledger()).toHaveLength(1);
  await cmd("approve", { text: `Sure! ${calendar}`, revision: 2 });
  await advance(50);
  expect((await view(true))[0].reminder).toBe(false);
  await cmd("inbound", { text: "Please resend the link", event: "lost" });
  await cmd("approve", { text: `Here it is ${calendar}`, revision: 4 });
  await advance(50);
  await cmd("book");
  await cmd("convert");
  expect(await view(true)).toMatchObject([
    { won: true, status: "Customer", choices: [] },
  ]);
});
// TOPIC: Test for the daily limit (one intro a day, midnight)
// WHY: Sends just before midnight, where a per-date limit would allow a second one minutes later.
test("openers stay 24 hours apart across midnight, not one per calendar day", async () => {
  const { cmd, view, advance } = await setup("web:");
  vi.setSystemTime(Date.UTC(2026, 11, 21, 23, 40));
  const contact = async (id: string) =>
    (await view()).find((c) => c.profile.id === id)!;
  await cmd("previewed", { text: (await contact("maya")).opener });
  await advance(900010);
  const sent = (await contact("maya")).history[0].at!;
  const { opener } = await contact("jo");
  await cmd("previewed", { person: "jo", text: opener });
  expect((await contact("jo")).due).toBe(sent + 86400000);
  await advance(86400000 - 1000);
  expect((await contact("jo")).revision).toBe(0);
  await advance(1000);
  expect((await contact("jo")).revision).toBe(1);
});
// TOPIC: Test for the 15-minute veto (pause, resume, undo window)
// WHY: Checks that nothing sends just before the window ends, and that resuming starts a full one.
test("pause, customer conversion, fresh window, then disconnect", async () => {
  const { cmd, advance, ledger } = await setup();
  await cmd("pause");
  await advance(900000);
  expect(await ledger()).toHaveLength(0);
  await cmd("customer");
  await cmd("resume");
  await advance(899998);
  expect(await ledger()).toHaveLength(0);
  await advance(10);
  expect((await ledger())[0].body).toContain("Jo");
  await cmd("disconnect");
  await advance(86400000);
  expect(await ledger()).toHaveLength(1);
});
test("undoing a skip puts the person back in front with a fresh window, still one intro a day", async () => {
  const { cmd, view, advance, ledger } = await setup("web:");
  const preview = async (person: string) => {
    const r = (await view()).find((c) => c.profile.id === person)!;
    await cmd("previewed", { person, text: r.opener });
  };
  await preview("maya");
  await advance(600000);
  await cmd("skip");
  await preview("jo");
  await advance(600000);
  await cmd("unskip");
  expect(
    (await view()).slice(0, 2).map((c) => [c.profile.id, c.status]),
  ).toEqual([
    ["maya", "Preview ready"],
    ["jo", "Queued"],
  ]);
  await preview("maya");
  // Both earlier timers run out in here.
  await advance(899990);
  expect(await ledger()).toHaveLength(0);
  await advance(50);
  expect((await ledger()).map((a) => a.body)).toEqual([
    expect.stringContaining("Maya"),
  ]);
  await preview("jo");
  await advance(3600000);
  expect(await ledger()).toHaveLength(1);
});
test("undo works while paused and nothing sends until resume", async () => {
  const { cmd, view, advance, ledger } = await setup();
  await cmd("skip");
  await cmd("pause");
  await cmd("unskip");
  await advance(3600000);
  expect(await ledger()).toHaveLength(0);
  await cmd("resume");
  expect((await view())[0].profile.id).toBe("maya");
  await advance(899990);
  expect(await ledger()).toHaveLength(0);
  await advance(20);
  expect((await ledger())[0].body).toContain("Maya");
});
test("only the employee's own skip can be undone", async () => {
  const { t, token, cmd, view, advance } = await setup();
  const blocked = async (id: string, employee?: "Leo") =>
    (await view(false, employee)).find((c) => c.profile.id === id)?.blocked;
  await cmd("connect", { employee: "Leo" });
  await expect(
    cmd("unskip", { employee: "Leo", person: "eli" }),
  ).rejects.toThrow();
  expect(await blocked("eli", "Leo")).toBe("Opted out");
  for (const person of ["oliver", "priya", "jo"])
    await expect(cmd("unskip", { person })).rejects.toThrow();

  // A later opt-out replaces a skip.
  const { profile } = (await view()).find((c) => c.profile.id === "jo")!;
  const reimport = (p: object) =>
    t.mutation(internal.intros.importNetwork, {
      token,
      employee: "Alex",
      account: "other",
      remote: false,
      profiles: [{ ...profile, employee: "Alex", ...p }],
    });
  await cmd("skip", { person: "jo" });
  await cmd("skip");
  await reimport({ suppression: "Opted out" });
  await expect(cmd("unskip", { person: "jo" })).rejects.toThrow();
  expect(await blocked("jo")).toBe("Opted out");
  await cmd("unskip");
  expect(await blocked("maya")).toBeNull();

  // She opts out after her intro went out.
  await advance(900010);
  await cmd("inbound", { event: "stop", text: "Please stop." });
  await expect(cmd("unskip")).rejects.toThrow();
  expect(await blocked("maya")).toBe("Opted out");
});
test("a company that became a customer stays out after a skip", async () => {
  const { t, token, cmd, view } = await setup();
  const { profile } = (await view())[0];
  await t.mutation(internal.intros.importNetwork, {
    token,
    employee: "Leo",
    account: "other",
    remote: false,
    profiles: [{ ...profile, id: "colleague", employee: "Leo" }],
  });
  await cmd("skip");
  await cmd("customer", { employee: "Leo", person: "colleague" });
  await expect(cmd("unskip")).rejects.toThrow();
  expect((await view()).find((c) => c.profile.id === "maya")?.blocked).toBe(
    "Existing customer",
  );
});
test("undoing a skip made while the draft was being written gets a new draft", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  vi.stubGlobal("fetch", async () =>
    claude({
      drafts: [
        "nine slides down to a one-page report, our Fridays at Brightside could never. how’d you pick what stayed?",
      ],
    }),
  );
  const { cmd, view, advance } = await setup("web:");
  await cmd("skip");
  await advance(50);
  await cmd("unskip");
  await advance(50);
  const [maya] = await view();
  expect(maya).toMatchObject({ source: "model", awaitingPreview: true });
  expect(maya.opener).toContain("how’d you pick what stayed?");
});
// TOPIC: Test for the calendar link rule (booking link, stale approval, duplicate webhook)
// WHY: The link is refused until the prospect asks for it.
test("private thread, duplicate events, stale approval and a confirmed link", async () => {
  const { cmd, advance, view, ledger } = await setup();
  await cmd("private");
  await advance(900010);
  expect(await view(true)).toHaveLength(0);
  await cmd("share");
  const inbound = { event: "m1", text: "yes, can you use our template?" };
  await cmd("inbound", inbound);
  await cmd("inbound", inbound);
  const [r] = await view(true);
  expect(r.revision).toBe(2);
  expect(r.choices).toHaveLength(3);
  await expect(
    cmd("approve", { revision: 2, text: "Here: https://cal.com/viktor/sam" }),
  ).rejects.toThrow();
  await cmd("inbound", { event: "m2", text: "sure, send me the link" });
  await expect(cmd("approve", { revision: 2, text: "old" })).rejects.toThrow();
  await cmd("approve", { revision: 3, text: (await view(true))[0].choices[0] });
  await advance(10);
  expect(await ledger()).toHaveLength(2);
  expect((await view(true))[0].status).toBe("Link sent");
  await cmd("book");
  expect((await view(true))[0].status).toBe("Booked");
});

// TOPIC: Test for the AI kill switch (MODEL_ENABLED)
// WHY: A key is set, the switch is off, and no request may leave.
test("the kill switch turns a configured model off", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  vi.stubEnv("MODEL_ENABLED", "false");
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  const { t, token, view, advance } = await setup("slack:");
  await advance(25);
  expect((await view())[0]).toMatchObject({ awaitingPreview: true });
  expect((await view())[0].opener).toContain("Maya");
  expect(
    await t.action(api.drafting.ask, {
      token,
      employee: "Nina",
      focus: "maya",
      recent: [],
      message: "Why Maya?",
    }),
  ).toMatchObject({ intent: "answer", text: expect.stringMatching(/\w/) });
  expect(send).not.toHaveBeenCalled();
});

test("model uses only this prospect and sender, preserves the preview and drops stale replies", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  const inputs: any[] = [];
  vi.stubGlobal("fetch", async (_url: string, options: RequestInit) => {
    const { system, messages } = JSON.parse(String(options.body));
    const input = JSON.parse(messages[0].content[0].text);
    inputs.push({ ...input, style: system });
    const drafts = input.history?.length
      ? [2, 0, 1]
      : [
          "How do you prepare your Friday updates?", // Ignores the shared memory.
          "Nine slides to one page, our Fridays at Brightside could never. How’d you pick what stayed?",
        ];
    return claude({ drafts });
  });
  const { view, cmd, advance, t, token, ledger } = await setup();
  expect((await view())[0].due).toBeUndefined();
  await advance(50);
  const [maya] = await view();
  expect(maya.source).toBe("model");
  expect(maya.opener).toContain(
    "hey Maya! nine slides to one page, our Fridays at Brightside could never. how’d you pick what stayed?",
  );
  expect(inputs).toHaveLength(1);
  const [input] = inputs;
  expect(input.style).toContain("lowercase");
  expect(input.prospect.about).toContain("Friday");
  expect(input.memory).toBe("our Fridays at Brightside");
  expect(JSON.stringify(input)).not.toContain("Sparrow");
  await advance(899940);
  expect(await ledger()).toHaveLength(0);
  await advance(100);
  expect((await ledger())[0].body).toBe(maya.opener);
  await cmd("inbound", { event: "a", text: "can you show me?" });
  await cmd("inbound", { event: "b", text: "yes, show me a blank sample" });
  await t.mutation(internal.intros.saveDrafts, {
    ref: maya._id,
    revision: 2,
    drafts: ["obsolete"],
  });
  expect((await view(true))[0].choices).toEqual([]);
  await advance(50);
  const choices = (await view(true))[0].choices;
  expect(choices).toHaveLength(3);
  expect(choices[0]).toContain("Is that the format you meant?");
  expect(choices[0]).toContain("Spend held at $500");
  expect((await view(true))[0].ranked).toBe(true);
  expect(inputs.at(-1).history.map((m: { text: string }) => m.text)).toEqual([
    maya.opener,
    "can you show me?",
    "yes, show me a blank sample",
  ]);
  await cmd("inbound", { event: "c", text: "stop" });
  await advance(50);
  // The intro, then one call to read her message and one to rank the replies. Not the stop.
  expect(inputs).toHaveLength(4);
  expect(JSON.stringify(inputs)).not.toContain(token);
  expect(await view(true)).toMatchObject([
    { status: "Opted out", choices: [] },
  ]);
  await expect(
    cmd("approve", { revision: 4, text: "One more thing" }),
  ).rejects.toThrow();
});

// The model writes for whoever the prompt names, and keeps a list of them.
function writer() {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  const lines: Record<string, string> = {
    "Maya Chen":
      "nine slides to one page, our Fridays at Brightside could never. how’d you pick what stayed?",
    "Jo Morris":
      "a whole afternoon digging for past briefs? hope the sponsor pitch was worth it. did you find them all?",
  };
  const drafted: string[] = [];
  vi.stubGlobal("fetch", async (_url: string, options: RequestInit) => {
    const { messages } = JSON.parse(String(options.body));
    const { name } = JSON.parse(messages[0].content[0].text).prospect;
    drafted.push(name);
    return claude({ drafts: [lines[name]] });
  });
  return drafted;
}
const named = (rows: any[], id: string) =>
  rows.find((c) => c.profile.id === id);

test("connecting drafts only the next person, and a sent intro starts the one after", async () => {
  const drafted = writer();
  const { cmd, view, advance } = await setup("web:");
  await advance(50);
  expect(drafted).toEqual(["Maya Chen"]);
  // The template Jo would fall back to isn't shown as if it were the draft.
  expect(named(await view(), "jo")).toMatchObject({
    status: "Queued",
    opener: "",
  });
  // Keeping a thread from Sales doesn't take Maya out of line: her intro still goes out.
  await cmd("private");
  await cmd("previewed", { text: named(await view(), "maya").opener });
  await advance(899000);
  expect(drafted).toEqual(["Maya Chen"]);
  await advance(1100);
  expect(named(await view(), "maya").status).toBe("Sent");
  await advance(50);
  expect(drafted).toEqual(["Maya Chen", "Jo Morris"]);
  expect(named(await view(), "jo")).toMatchObject({
    status: "Preview ready",
    source: "model",
    opener: expect.stringContaining("past briefs"),
  });
});
test("skipping someone mid-draft starts the next draft, but not while paused", async () => {
  const drafted = writer();
  const { cmd, view, advance } = await setup("web:");
  await cmd("pause");
  await cmd("skip");
  await advance(31000);
  expect(drafted).toEqual([]);
  await cmd("resume");
  await advance(50);
  expect(drafted).toEqual(["Jo Morris"]);
  expect(named(await view(), "jo").status).toBe("Preview ready");
});
test("turning the model on later never rewrites an intro the employee edited", async () => {
  const { cmd, view, advance } = await setup("web:");
  const { opener } = named(await view(), "maya");
  await cmd("previewed", { text: opener });
  await cmd("edit", {
    revision: 0,
    original: opener,
    text: "Hey Maya, lunch?",
  });
  const drafted = writer();
  await cmd("pause");
  await cmd("resume");
  await advance(50);
  expect(drafted).toEqual([]);
  expect(named(await view(), "maya").opener).toBe("Hey Maya, lunch?");
});
test("undoing a skip never rewrites an intro the employee edited", async () => {
  const { cmd, view, advance } = await setup("web:");
  const { opener } = named(await view(), "maya");
  await cmd("previewed", { text: opener });
  await cmd("edit", {
    revision: 0,
    original: opener,
    text: "Hey Maya, lunch?",
  });
  const drafted = writer();
  await cmd("skip", { person: "jo" });
  await cmd("unskip", { person: "jo" });
  await advance(50);
  expect(drafted).toEqual([]);
  expect(named(await view(), "maya")).toMatchObject({
    opener: "Hey Maya, lunch?",
    status: "Preview ready",
  });
});
test.each(["maya", "jo"])(
  "a coworker's new customer at %s's company never stalls the queue or restarts a preview",
  async (id) => {
    const drafted = writer();
    const { t, token, cmd, view, advance } = await setup("web:");
    await advance(50);
    const { opener } = named(await view(), "maya");
    await cmd("previewed", { text: opener });
    const { due } = named(await view(), "maya");
    await advance(60000);
    const { profile } = named(await view(), id);
    await t.mutation(internal.intros.importNetwork, {
      token,
      employee: "Leo",
      account: "other",
      remote: false,
      profiles: [{ ...profile, id: "colleague", employee: "Leo" }],
    });
    await cmd("customer", { employee: "Leo", person: "colleague" });
    await advance(50);
    const rows = await view();
    expect(named(rows, id).status).toBe("Existing customer");
    if (id === "maya")
      expect(named(rows, "jo")).toMatchObject({
        status: "Preview ready",
        source: "model",
      });
    else
      expect(named(rows, "maya")).toMatchObject({ status: "Scheduled", due });
    expect(drafted.includes("Jo Morris")).toBe(id === "maya");
  },
);
test("without previews, the next draft keeps its date after a send", async () => {
  const drafted = writer();
  const { view, advance, ledger } = await setup();
  await advance(50);
  const { due } = named(await view(), "jo");
  await advance(900000);
  expect(await ledger()).toHaveLength(1);
  await advance(50);
  expect(drafted).toEqual(["Maya Chen", "Jo Morris"]);
  expect(named(await view(), "jo")).toMatchObject({ source: "model", due });
  await advance(86400000);
  expect((await ledger())[1].body).toContain("past briefs");
});
test("without previews, a skip moves the next person up to today", async () => {
  writer();
  const { cmd, view, advance } = await setup();
  await advance(50);
  expect(named(await view(), "jo").due - Date.now()).toBeGreaterThan(86400000);
  await cmd("skip");
  await advance(50);
  const jo = named(await view(), "jo");
  expect(jo.source).toBe("model");
  expect(jo.due - Date.now()).toBeLessThanOrEqual(900000);
});
test("without previews, someone who is due before they have a draft gets one and a full veto window", async () => {
  const drafted = writer();
  const { t, token, cmd, view, advance, ledger } = await setup();
  await advance(50);
  const { maya, jo } = {
    maya: named(await view(), "maya"),
    jo: named(await view(), "jo"),
  };
  // A coworker's customer takes Maya out of line, so nothing Nina does moves it on.
  await t.mutation(internal.intros.importNetwork, {
    token,
    employee: "Leo",
    account: "other",
    remote: false,
    profiles: [{ ...maya.profile, id: "colleague", employee: "Leo" }],
  });
  await cmd("customer", { employee: "Leo", person: "colleague" });
  expect(named(await view(), "maya").blocked).toBe("Existing customer");
  await advance(jo.due - Date.now() + 50);
  await advance(50);
  expect(drafted).toContain("Jo Morris");
  expect(await ledger()).toHaveLength(0);
  const ready = named(await view(), "jo");
  expect(ready.opener).toContain("past briefs");
  expect(ready.due - Date.now()).toBeGreaterThan(890000);
  await advance(900000);
  expect((await ledger())[0].body).toBe(ready.opener);
});

test("unsafe model links fall back to the preview and cannot replace it later", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  vi.stubGlobal("fetch", async () =>
    claude({ drafts: ["How about evil.example?"] }),
  );
  const { t, view, advance } = await setup();
  await advance(10);
  const [maya] = await view();
  expect(maya.source).toBe("template");
  expect(maya.opener).not.toContain("evil");
  await t.mutation(internal.intros.saveDrafts, {
    ref: maya._id,
    revision: 0,
    drafts: ["late"],
  });
  expect((await view())[0].opener).toBe(maya.opener);
});

test("employee queues share only sent, non-private referrals and never duplicate Maya", async () => {
  const { cmd, view, advance, ledger } = await setup();
  await cmd("connect", { employee: "Leo" });
  await cmd("connect", { employee: "Alex" });
  expect((await view(false, "Leo")).map((r) => r.profile.id)).not.toContain(
    "maya",
  );
  await expect(cmd("skip", { employee: "Leo" })).rejects.toThrow();
  await cmd("pause");
  await advance(900010);
  expect((await view(true)).map((r) => r.profile.name).sort()).toEqual([
    "Ben Cho",
    "Rosa Kim",
  ]);
  expect(
    (await view(true)).find((r) => r.profile.id === "rosa")?.opener,
  ).toMatch(/^Hi Rosa,/);
  expect(
    (await view(true)).find((r) => r.profile.id === "ben")?.opener,
  ).toMatch(/^Hey Ben\./);
  await cmd("private", { employee: "Leo", person: "rosa" });
  await cmd("resume");
  await advance(900010);
  expect((await view(true)).map((r) => r.profile.name).sort()).toEqual([
    "Ben Cho",
    "Maya Chen",
  ]);
  await cmd("disconnect", { employee: "Alex" });
  expect((await view(true)).map((r) => r.profile.name)).toEqual(["Maya Chen"]);
  await cmd("reset");
  await advance(86400000);
  expect(await ledger()).toHaveLength(3);
  for (const employee of ["Leo", "Alex", "Nina"] as const)
    expect(await view(false, employee)).toEqual([]);
});

test("hesitation and privacy questions do not solicit meetings or claim support", async () => {
  const { cmd, view, advance } = await setup();
  await advance(900010);
  for (const text of [
    "Yes",
    "I'm not ready, can you show me later?",
    "Why switch?",
    "Can you show me how you store candidate names?",
  ]) {
    await cmd("inbound", { event: text, text });
    const options = (await view(true))[0].choices;
    expect(options).toHaveLength(3);
    expect(options.join(" ")).not.toContain("cal.com");
    if (text.includes("names")) expect(options[0]).toContain("hosted");
  }
});

test("a stronger late import can claim an unsent prospect but cannot override an opt-out", async () => {
  const { t, token, view, cmd, advance, ledger } = await setup();
  await cmd("connect", { employee: "Leo" });
  await advance(900010);
  await cmd("inbound", { event: "stop", text: "Please stop." });
  await expect(cmd("approve", { revision: 2, text: "more" })).rejects.toThrow();
  await cmd("disconnect");
  await cmd("connect");
  const maya = (await view()).find((c) => c.profile.id === "maya")!;
  expect(maya.status).toBe("Opted out");
  expect(maya.choices).toEqual([]);
  await t.mutation(internal.intros.importNetwork, {
    token,
    employee: "Alex",
    account: "other",
    remote: false,
    profiles: [{ ...maya.profile, employee: "Alex" }],
  });
  expect(await view(false, "Alex")).toEqual([]);
  await advance(86400010);
  expect((await ledger()).filter((a) => a.body.includes("Maya"))).toHaveLength(
    1,
  );
});

test("independent imports share customer exclusions and transfer only unreserved prospects", async () => {
  const { t, token, cmd, view, advance, ledger } = await setup();
  const [maya, jo] = await view();
  await cmd("customer");
  await t.mutation(internal.intros.importNetwork, {
    token,
    employee: "Leo",
    account: "other",
    remote: false,
    profiles: [
      { ...maya.profile, id: "new", employee: "Leo", role: "VP Sales" },
      {
        ...jo.profile,
        employee: "Leo",
        workedTogether: true,
        role: "Co-founder & CEO",
      },
      {
        ...jo.profile,
        employee: "Leo",
        id: "intern",
        role: "Sales intern, office of CEO",
      },
    ],
  });
  expect((await view()).find((r) => r.profile.id === "jo")).toBeUndefined();
  const rows = await view(false, "Leo");
  expect(rows.find((r) => r.profile.id === "new")?.blocked).toBe(
    "Existing customer",
  );
  expect(rows.find((r) => r.profile.id === "intern")?.blocked).toBe(
    "Outside target role",
  );
  await advance(900010);
  expect((await ledger()).filter((a) => a.body.includes("Jo"))).toHaveLength(1);
  expect(
    (await view(true)).find((r) => r.profile.id === "jo")?.profile.employee,
  ).toBe("Leo");
});

// TOPIC: Test for the sending kill switch (OUTREACH_ENABLED)
// WHY: Flips it while an approval and later intros are waiting.
test("global switch stops pending sends and approvals", async () => {
  const { cmd, view, advance, ledger } = await setup();
  await advance(900010);
  await cmd("inbound", { event: "demo", text: "Can we schedule a demo?" });
  const [r] = await view(true);
  vi.stubEnv("OUTREACH_ENABLED", "false");
  await expect(
    cmd("approve", { revision: r.revision, text: r.choices[0] }),
  ).rejects.toThrow();
  await advance(86400000);
  expect(await ledger()).toHaveLength(1);
});

// TOPIC: Test for the hot-swappable LinkedIn layer (gateway, adapter, idempotency key, webhook)
// WHY: Runs the same app against a stubbed gateway. A failed send is retried with the same key.
test("gateway verifies membership, retries by stable key, syncs once and ignores browser identity", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 21, 10));
  vi.stubEnv("INTRO_PROVIDER", "gateway");
  vi.stubEnv("INTRO_GATEWAY_URL", "https://stub.invalid");
  vi.stubEnv("INTRO_GATEWAY_KEY", "stub");
  vi.stubEnv("INTRO_WEBHOOK_KEY", "callback");
  vi.stubEnv(
    "INTRO_MEMBERS",
    JSON.stringify({ employee1: { workspace: "acme", employee: "Nina" } }),
  );
  vi.stubEnv("OUTREACH_ENABLED", "true");
  const sends: { key: string; account: string; recipient: string }[] = [];
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    const args = JSON.parse(String(options.body));
    switch (new URL(url).pathname) {
      case "/connect":
        return Response.json({ account: "acct" });
      case "/connections":
        return Response.json(
          args.cursor === "more"
            ? { ids: ["p2"] }
            : { ids: ["p1"], nextCursor: "more" },
        );
      case "/enrich":
        return Response.json({
          profiles: args.ids.map((id: string) => ({
            id,
            name: "Test Person",
            unusedProviderField: true,
            company: "Other",
            role: "VP Sales",
            workedTogether: false,
            facts: { task: "briefs", example: "draft briefs" },
          })),
        });
      case "/send":
        sends.push(args);
        return sends.length !== 2
          ? new Response(null, { status: 503 })
          : Response.json({ messageId: "receipt" });
      case "/lookup":
        return Response.json({ messageId: null });
      default:
        throw Error("Unexpected request");
    }
  });
  const t = convexTest(schema, modules);
  const user = t.withIdentity({ tokenIdentifier: "employee1" });
  const args = { token: crypto.randomUUID(), employee: "Nina" as const };
  await expect(t.action(api.provider.connect, args)).rejects.toThrow();
  await expect(
    user.action(api.provider.connect, { ...args, employee: "Leo" }),
  ).rejects.toThrow();
  await expect(
    user.query(api.intros.view, { ...args, sales: true }),
  ).rejects.toThrow();
  await user.action(api.provider.connect, args);
  expect(
    (await user.query(api.intros.view, { ...args, sales: false }))?.contacts,
  ).toHaveLength(2);
  for (const op of [
    "reset",
    "jump",
    "timeout",
    "inbound",
    "book",
    "convert",
    "remind",
  ])
    await expect(
      user.mutation(api.intros.command, { ...args, op, person: "p1" }),
    ).rejects.toThrow();
  const advance = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    await t.finishInProgressScheduledFunctions();
  };
  await advance(900010);
  await advance(10);
  await advance(30010);
  await advance(10);
  expect(sends).toHaveLength(2);
  expect(sends[0]).toMatchObject({ account: "acct", recipient: "p1" });
  expect(sends[0].key).toBe(sends[1].key);
  const webhook = (
    secret: string,
    body = "Can we schedule a demo?",
    messageId = "m1",
  ) =>
    t.fetch("/network/incoming", {
      method: "POST",
      headers: { authorization: `Bearer ${secret}` },
      body: JSON.stringify({
        account: "acct",
        recipient: "p1",
        messageId,
        body,
      }),
    });
  expect((await webhook("wrong")).status).toBe(401);
  for (let i = 0; i < 2; i++)
    expect((await webhook("callback")).status).toBe(204);
  await user.mutation(api.intros.command, { ...args, op: "disconnect" });
  await user.action(api.provider.connect, {
    ...args,
    token: crypto.randomUUID(),
  });
  const state = await user.query(api.intros.view, {
    ...args,
    token: crypto.randomUUID(),
    sales: false,
  });
  const r = state!.contacts.find((r) => r.profile.id === "p1")!;
  expect(r.history).toHaveLength(2);
  expect(r.choices[0]).toContain(calendar);
  await advance(3600000);
  expect(sends).toHaveLength(2);
  await user.mutation(api.intros.command, {
    ...args,
    op: "approve",
    person: "p1",
    revision: r.revision,
    text: r.choices[0],
  });
  await advance(10);
  expect(sends).toHaveLength(3);
  expect((await webhook("callback", "Please stop, thanks.", "m2")).status).toBe(
    204,
  );
  await advance(600000);
  expect(sends).toHaveLength(3);
  const stopped = await user.query(api.intros.view, { ...args, sales: false });
  expect(stopped!.contacts.find((c) => c.profile.id === "p1")?.blocked).toBe(
    "Opted out",
  );
});
