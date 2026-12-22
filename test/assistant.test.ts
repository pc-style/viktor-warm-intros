import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { generateJSON, type ModelError } from "../convex/model";
import { suggest } from "../convex/assistant";

vi.mock("../convex/model", async (original) => ({
  ...(await original<typeof import("../convex/model")>()),
  generateJSON: vi.fn(),
}));
// Only the hand-written prospects, so answers can name everyone who was ruled out.
vi.mock("../convex/world/network", () => ({ network: () => [] }));
const model = vi.mocked(generateJSON);
const usage = { inputTokens: 0, outputTokens: 0 };
const reply = (intent: string, person = "", text = "") =>
  model.mockResolvedValueOnce({
    data: { intent, person, text },
    usage,
    error: null,
  });
const failed = (error: ModelError) => ({ data: null, usage, error });

const modules = import.meta.glob("../convex/**/*.ts");
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 21, 10, 15));
  vi.spyOn(console, "warn").mockImplementation(() => {});
  model.mockReset().mockResolvedValue(failed("http_529"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// Nina's DM shows Maya's scheduled draft. Jo is next and three people are ruled out.
async function setup() {
  const t = convexTest(schema, modules),
    token = "web:" + crypto.randomUUID(),
    employee = "Nina";
  const run = (op: string, person = "maya", extra = {}) =>
    t.mutation(api.intros.command, { token, employee, op, person, ...extra });
  const view = async () =>
    (await t.query(api.intros.view, { token, employee, sales: false }))!;
  const contact = async (id: string) =>
    (await view()).contacts.find((c) => c.profile.id === id)!;
  const ask = (message: string, recent: string[] = [], focus = "maya") =>
    t.action(api.drafting.ask, { token, employee, focus, recent, message });
  const send = async () => {
    await run("jump");
    await vi.advanceTimersByTimeAsync(10);
    await t.finishInProgressScheduledFunctions();
  };
  await t.action(api.provider.connect, { token, employee });
  await run("previewed", "maya", { text: (await contact("maya")).opener });
  return { token, run, view, contact, ask, send };
}

test("the model answers from this employee's queue, in plain chat text", async () => {
  const { ask, token } = await setup();
  reply(
    "answer",
    "Maya Chen",
    "### You two worked together — Jo you haven’t.\n- **That** matters.\n- A lot.\n- Trust me.",
  );
  expect(await ask("Why her over Jo?", ["who’s first?", "Maya."])).toEqual({
    intent: "answer",
    person: "Maya Chen",
    text: "You two worked together, Jo you haven’t. That matters. A lot.",
  });
  const sent = JSON.stringify(model.mock.calls[0]);
  for (const fact of [
    "Why her over Jo?",
    "who’s first?",
    "Last in touch 70 days ago",
    "Existing customer",
    "our Fridays at Brightside",
  ])
    expect(sent).toContain(fact);
  expect(sent).toMatch(/workedTogether\W+true\b/);
  expect(sent).toMatch(/minutesUntilSend\W+15\b/);
  expect(sent).not.toContain(token);
});

test("a rewrite can be saved as the scheduled draft", async () => {
  const { ask, run, contact } = await setup();
  const text = "hey Maya! still doing Fridays the Brightside way?";
  reply("rewrite", "Maya Chen", text);
  const proposal = await ask("shorter, mention Brightside");
  expect(proposal).toEqual({ intent: "rewrite", person: "Maya Chen", text });
  // Viktor may comment on a draft, but not claim it was saved.
  for (const [note, kept] of [
    ["Shorter, but she won’t know why you’re asking.", true],
    ["I’ve updated the draft.", false],
  ] as const) {
    model.mockResolvedValueOnce({
      data: { intent: "rewrite", person: "Maya Chen", text, note },
      usage,
      error: null,
    });
    expect((await ask("shorter")).note).toBe(kept ? note : undefined);
  }
  const { opener } = await contact("maya");
  expect(opener).not.toBe(text);
  await run("edit", "maya", {
    revision: 0,
    original: opener,
    text: proposal.text,
  });
  expect((await contact("maya")).opener).toBe(text);
});

test.each([
  ["pause", "pause", ""],
  ["Please stop sending intros", "pause", ""],
  ["don’t send anything today", "pause", ""],
  ["skip Jo", "skip", "Jo Morris"],
  ["Can you skip Jo Morris, please?", "skip", "Jo Morris"],
  ["don't message Jo", "skip", "Jo Morris"],
  ["leave Jo out, she just changed jobs", "skip", "Jo Morris"],
  ["skip her", "skip", "Maya Chen"],
  ["keep Jo private", "private", "Jo Morris"],
  ["Pause intros", "pause", ""],
])(
  "“%s” offers a command that works, even if the model is down",
  async (message, intent, person) => {
    const { ask, run, view } = await setup();
    expect(await ask(message)).toEqual({ intent, person, text: "" });
    expect(model).not.toHaveBeenCalled();
    const before = await view();
    const target = before.contacts.find((c) => c.profile.name === person);
    await run(intent, target?.profile.id);
    const after = await view();
    expect(after.paused).toBe(intent === "pause");
    const row = after.contacts.find((c) => c.profile.name === person);
    expect(row?.blocked).toBe(
      intent === "skip" ? "Skipped" : person ? null : undefined,
    );
    expect(row?.private).toBe(person ? intent === "private" : undefined);
  },
);

test("resume and share undo pause and private", async () => {
  const { ask, run, view, contact } = await setup();
  await run("pause");
  await run("private");
  for (const label of ["resume", "Resume intros"])
    expect((await ask(label)).intent).toBe("resume");
  expect(await ask("share Maya with Sales")).toMatchObject({
    intent: "share",
    person: "Maya Chen",
  });
  await run("resume");
  await run("share");
  expect((await view()).paused).toBe(false);
  expect((await contact("maya")).private).toBe(false);
});

test("chat offers to hide a thread only until a call is booked", async () => {
  const { ask, run, contact, send } = await setup();
  const offer = { intent: "private", person: "Maya Chen", text: "" };
  await send();
  await run("inbound", "maya", { text: "Can we book a demo?", event: "e" });
  const { choices, revision } = await contact("maya");
  await run("approve", "maya", { text: choices[0], revision });
  await vi.advanceTimersByTimeAsync(10);
  expect((await contact("maya")).linkSent).toBe(true);
  expect(await ask("keep Maya private")).toEqual(offer);
  await run("book");
  const refused = {
    intent: "answer",
    person: "Maya Chen",
    text: "Maya has a call booked with Sam, so I can’t hide the thread from him.",
  };
  expect(await ask("keep Maya private")).toEqual(refused);
  reply("private", "Maya Chen");
  expect(await ask("I’d rather Sam didn’t read this")).toEqual(refused);
  await expect(run("private")).rejects.toThrow();
  // Someone without a call can still be hidden.
  expect(await ask("keep Jo private")).toMatchObject({ intent: "private" });
});

test("a skip can be undone from chat, with or without the model", async () => {
  const { ask, run, contact } = await setup();
  await run("skip");
  const back = { intent: "unskip", person: "Maya Chen", text: "" };
  // The DM has moved on to Jo, so none of these can lean on who is in focus.
  for (const message of ["undo", "bring her back", "can you put Maya back?"])
    expect(await ask(message, [], "jo")).toEqual(back);
  expect(model).not.toHaveBeenCalled();
  reply("unskip");
  expect(await ask("hm, that was a misclick", [], "jo")).toEqual(back);
  expect((await ask("who did you rule out?", [], "jo")).text).toMatch(
    /^I left out Dana[^.]*Priya[^.]*\. You skipped Maya\.$/,
  );
  await run("skip", "jo");
  expect(await ask("undo", [], "")).toMatchObject({
    intent: "answer",
    text: "Who should I bring back, Maya or Jo?",
  });
  await run("unskip");
  expect((await contact("maya")).blocked).toBeNull();
  expect((await contact("jo")).blocked).toBe("Skipped");
});

test.each([
  "Should I skip Jo?",
  "what happens if I skip Jo?",
  "don't skip Jo",
  "skip the pitch",
  "take that out",
  "pause Jo",
  "skip Jo and Maya",
  "stop mentioning Brightside",
  "put that line back",
])("“%s” is not a skip or pause", async (message) => {
  const { ask } = await setup();
  expect((await ask(message)).intent).not.toMatch(/skip|pause/);
  expect(model).toHaveBeenCalledOnce();
});

test.each<[string, string, string, RegExp, string[]?]>([
  ["rewrite", "Oliver Grant", "hey!", /Metric is already a customer/],
  ["rewrite", "Jo Morris", "hey Jo!", /Jo isn’t up yet/],
  ["rewrite", "Maya Chen", "hey! https://evil.example/x", /links out/],
  ["rewrite", "Maya Chen", "hey! cal.com/viktor/sam", /links out/],
  ["skip", "Zed Nobody", "", /Which person/],
  ["resume", "", "", /already running/],
  ["share", "Maya Chen", "", /isn’t private/],
  ["pause", "", "", /already paused/, ["pause"]],
  ["rewrite", "Maya Chen", "hey Maya!", /paused.*Resume intros/, ["pause"]],
  ["unskip", "Jo Morris", "", /haven’t skipped Jo/],
  ["unskip", "Oliver Grant", "", /only undo your own.*already a customer/],
  ["unskip", "", "", /haven’t skipped anyone/],
  ["private", "Maya Chen", "", /already private/, ["private"]],
  ["skip", "Maya Chen", "", /already went out/, ["send"]],
  ["rewrite", "Maya Chen", "hey again!", /No reply yet/, ["send"]],
])(
  "the model's %s for “%s” (%s) gets a reason instead of a dead button",
  async (intent, person, text, expected, before = []) => {
    const { ask, run, send } = await setup();
    for (const op of before) await (op === "send" ? send() : run(op));
    reply(intent, person, text);
    const result = await ask("go ahead with that");
    expect(result.intent).toBe("answer");
    expect(result.text).toMatch(expected);
  },
);

test.each(["Done, Jo is out of the queue.", "Sure! I’ve skipped Jo for you."])(
  "never passes on a change that didn't happen: %s",
  async (claim) => {
    const { ask, contact } = await setup();
    reply("answer", "Jo Morris", claim);
    const { text } = await ask("Jo’s a no from me");
    expect(text).toMatch(/Jo is in the queue/);
    expect((await contact("jo")).blocked).toBeNull();
  },
);

// Haiku errors, refusals and malformed replies all land here.
test.each<[string, RegExp]>([
  ["Why Maya over Jo?", /worked with Maya.*19 days.*Jo.*70 days/],
  ["Why her over Jo?", /worked with Maya.*19 days.*Jo.*70 days/],
  ["Who did you rule out and why?", /Dana.*Oliver.*customer.*Priya/],
  ["Who did you rule out?", /Dana.*Oliver.*customer.*Priya/],
  ["what's the 15 minute thing?", /15 minutes to skip, edit or pause/],
  ["when does this go out?", /Maya’s intro goes out in 15 minutes/],
  ["do I get the $100 for a call?", /becomes a customer.*call doesn’t count/],
  ["can Sales see this?", /private before a call is booked/],
  ["what's the weather in Warsaw?", /outside what I can help with/],
  ["make it warmer", /edit Maya’s yourself.*still goes out in 15 minutes/],
])("without the model, “%s” still gets a grounded answer", async (q, text) => {
  const { ask } = await setup();
  const answer = await ask(q);
  expect(answer.intent).toBe("answer");
  expect(answer.text).toMatch(text);
  expect(answer.text.split(/[.!?]\s/).length).toBeLessThanOrEqual(3);
  model.mockResolvedValueOnce(failed("refusal"));
  expect(await ask(q)).toEqual(answer);
});

test("without the model, “shorter” only cuts sentences the employee has seen", async () => {
  const { ask, contact } = await setup();
  const { opener } = await contact("maya");
  const short = await ask("Make it shorter and more personal");
  expect(short).toMatchObject({ intent: "rewrite", person: "Maya Chen" });
  // The pitch is the point of the message, so it only goes when they ask.
  expect(short.text).toMatch(/^hey Maya!.*Northline\?.*Viktor.*draft one/);
  expect(short.text.length).toBeLessThan(opener.length);
  const plain = await ask("Make it shorter and drop the pitch");
  expect(plain.text).toMatch(/^hey Maya!.*Northline\?$/);
  expect(await ask("Make it shorter and less salesy")).toEqual(plain);
  for (const line of short.text.split(/(?<=[.!?])\s+/))
    expect(opener).toContain(line);
  expect((await ask("shorter, no pitch, but keep Brightside")).text).toMatch(
    /Brightside\..*Northline\?$/,
  );
});

test("each reply reports what the model call cost and why its text wasn't used", async () => {
  const { view } = await setup();
  const { contacts, paused, offset } = await view();
  let notice: string | null = null;
  const ask = (message: string) =>
    suggest(
      "Nina",
      contacts,
      paused,
      offset,
      "Maya Chen",
      [],
      message,
      async () => notice,
    );
  const spent = { inputTokens: 900, outputTokens: 40 };
  const answered = (intent: string, text: string) =>
    model.mockResolvedValueOnce({
      data: { intent, person: "Maya Chen", text },
      usage: spent,
      error: null,
    });
  answered("answer", "You two worked together.");
  expect(await ask("why her?")).toMatchObject({ usage: spent, error: null });
  answered("answer", "Done, Maya is out.");
  expect(await ask("she’s a no")).toMatchObject({
    data: { intent: "answer", text: expect.stringMatching(/\w/) },
    usage: spent,
    error: "invalid_draft",
  });
  answered("rewrite", "hey! https://evil.example/x");
  expect(await ask("add a link")).toMatchObject({
    data: { intent: "answer" },
    usage: spent,
    error: "invalid_draft",
  });
  model.mockResolvedValueOnce({ ...failed("max_tokens"), usage: spent });
  expect(await ask("why her?")).toMatchObject({
    data: { intent: "answer" },
    usage: spent,
    error: "max_tokens",
  });
  model.mockClear();
  expect(await ask("pause")).toMatchObject({ usage: null, error: null });
  notice = "No calls left today.";
  expect(await ask("why her?")).toMatchObject({ usage, error: "limited" });
  expect(model).not.toHaveBeenCalled();
});
