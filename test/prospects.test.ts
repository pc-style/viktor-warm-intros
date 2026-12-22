import { convexTest } from "convex-test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { afterEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import {
  calendar,
  decision,
  fresh,
  replies,
  unshown,
} from "../convex/conversation";
import { persona } from "../convex/personas";
import { knowTitles } from "./titles";

const modules = import.meta.glob([
  "../convex/**/*.ts",
  "!../convex/convex.config.ts",
]);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Call = {
  system: string;
  input: { history: { from: string; text: string }[]; options?: string[] };
};
type Answer = (call: Call) => unknown;
// Stands in for Haiku. Each kind of request is told apart by the fields it asks for.
function model(answers: { prospect?: Answer; replies?: Answer }) {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const calls = { prospect: [] as Call[], replies: [] as Call[] };
  const fetch = vi.fn(async (_url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body));
    const fields = body.output_config.format.schema.properties;
    const kind = fields.move ? "prospect" : fields.direct ? "replies" : null;
    const call = {
      system: body.system,
      input: JSON.parse(body.messages[0].content[0].text),
    };
    if (kind) calls[kind].push(call);
    // Reads messages the way the rules do, so these tests are about the replies.
    const said = call.input.history?.at(-1)?.text ?? "";
    const { closed, call: asks, offer, resending } = decision(said);
    const reading = {
      stop: closed === "Opted out",
      answer: closed ? "no" : asks ? "call" : offer ? "interested" : "open",
      resend: resending,
    };
    // Ranking keeps the order. Most messages don't ask about the bonus.
    const value = kind
      ? await answers[kind]?.(call)
      : fields.drafts && call.input.options
        ? { drafts: [2, 0, 1] }
        : fields.stop
          ? reading
          : undefined;
    if (!value) return new Response(null, { status: 400 });
    if (kind === "replies")
      Object.assign(value, { asksAboutBonus: false, unknown: "", ...value });
    return Response.json({
      stop_reason: "end_turn",
      content: [{ type: "text", text: JSON.stringify(value) }],
      usage: { input_tokens: 700, output_tokens: 40 },
    });
  });
  vi.stubGlobal("fetch", fetch);
  return calls;
}

// Sends the opener to one person and stops just after the receipt.
async function sent(id: string, employee: string, opener?: string) {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 21, 10, 15));
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  await knowTitles(t);
  const secret = process.env.INTRO_SERVER_SECRET;
  const token = "web:" + crypto.randomUUID();
  const contacts = async () =>
    (await t.query(api.intros.view, { secret, token, employee, sales: false }))!
      .contacts;
  const view = async () => (await contacts()).find((c) => c.profile.id === id)!;
  const cmd = (op: string, extra: { [key: string]: unknown } = {}) =>
    t.mutation(api.intros.command, {
      secret,
      token,
      employee,
      op,
      person: id,
      ...extra,
    });
  const advance = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    for (let i = 0; i < 3; i++) {
      await t.finishInProgressScheduledFunctions();
      await vi.advanceTimersByTimeAsync(1);
    }
  };
  await t.action(api.provider.connect, { secret, token, employee });
  await advance(10);
  for (const c of await contacts())
    if (c.profile.id !== id && !c.blocked)
      await cmd("skip", { person: c.profile.id });
  // Only the next person gets a draft, so the skips may have just started this one.
  await advance(10);
  await cmd("previewed", { text: (await view()).opener });
  if (opener) {
    await cmd("edit", {
      revision: 0,
      original: (await view()).opener,
      text: opener,
    });
    await cmd("previewed", { text: opener });
  }
  await cmd("jump");
  await advance(10);
  expect((await view()).history).toHaveLength(1);
  const approve = async (text: string) => {
    await cmd("approve", { text, revision: (await view()).revision });
    await advance(10);
  };
  return { view, cmd, advance, approve };
}

test("a prospect answers the message that was sent, asks for a call and books it", async () => {
  const opener = "hey Maya! who picks the headline number on Fridays?";
  const lines = [
    { move: "reply", text: "me, usually — five minutes before it goes out" },
    // Viktor wouldn't read this as asking for a call.
    { move: "meet", text: "ok that would save my Friday" },
    { move: "book", text: "" },
  ];
  const calls = model({
    prospect: () => lines[calls.prospect.length - 1],
    replies: () => ({
      direct: "five minutes is tight",
      curious: "what do you check first?",
      brief: "ha, same here",
    }),
  });
  const { view, advance, approve } = await sent("maya", "Nina", opener);
  await advance(21000);
  expect((await view()).history).toHaveLength(1);
  await advance(1000);
  expect(calls.prospect[0].input.history).toEqual([
    { from: "sender", text: opener },
  ]);
  let maya = await view();
  expect(maya.history.at(-1)).toMatchObject({
    incoming: true,
    body: "me, usually, five minutes before it goes out",
  });
  expect(calls.replies[0].input.history.at(-1)!.text).toBe(
    maya.history.at(-1)!.body,
  );
  expect(JSON.stringify(calls.replies[0].input)).not.toContain("$500");
  expect(maya).toMatchObject({
    source: "model",
    ending: "",
    choices: [
      "five minutes is tight",
      "what do you check first?",
      "ha, same here",
    ],
  });

  await approve(maya.choices[1]);
  await advance(27000);
  maya = await view();
  expect(maya.history.at(-1)!.body).toBe(
    "ok that would save my Friday. can we set up a call?",
  );
  expect(maya.choices).toHaveLength(3);
  for (const choice of maya.choices)
    expect(choice.split(calendar)).toHaveLength(2);
  expect(maya.choices[0]).toMatch(/^five minutes is tight /);

  await approve(maya.choices[0]);
  expect((await view()).booked).toBe(false);
  await advance(38000);
  expect(await view()).toMatchObject({ booked: true, status: "Booked" });
});

test("each prospect gets their own persona, and Ben never answers", async () => {
  const calls = model({ prospect: () => ({ move: "ignore", text: "" }) });
  for (const [id, employee] of [
    ["maya", "Nina"],
    ["jo", "Nina"],
    ["rosa", "Leo"],
    ["ben", "Alex"],
  ]) {
    const { view, advance } = await sent(id, employee);
    await advance(120000);
    expect((await view()).history).toHaveLength(1);
  }
  expect(calls.prospect).toHaveLength(3);
  expect(calls.prospect[0].system).toContain("lowercase");
  expect(calls.prospect[1].system).toContain("Just hired someone");
  expect(calls.prospect[2].system).toContain("confidential");
});

test("a turned-down intro closes even when the wording is soft", async () => {
  model({
    prospect: () => ({ move: "pass", text: "Bit much for a Monday, Nina" }),
  });
  const { view, advance } = await sent("jo", "Nina", "buy Viktor today, Jo!!");
  await advance(86000);
  expect(await view()).toMatchObject({ status: "Not interested", choices: [] });
});

test.each([
  ["a link", { move: "reply", text: "see jo-morris.example/brief" }],
  ["an accidental refusal", { move: "reply", text: "not for me to decide" }],
  ["a booking without a link", { move: "book", text: "" }],
  ["an empty reply", { move: "reply", text: " " }],
  ["a provider error", undefined],
])("falls back to the script after %s", async (_name, answer) => {
  model({ prospect: () => answer });
  const { view, advance } = await sent("jo", "Nina");
  await advance(86000);
  const jo = await view();
  expect(jo.history.at(-1)!.body).toBe(persona("jo")!.script.first);
  expect(jo).toMatchObject({ blocked: null, booked: false });
  expect(jo.choices).toHaveLength(3);
});

// Drafting Rosa's opener takes the first call of the day.
test.each([
  { ceiling: 1, prospect: 0, replies: 0 },
  { ceiling: 2, prospect: 1, replies: 0 },
  { ceiling: 3, prospect: 1, replies: 0 },
  { ceiling: 4, prospect: 1, replies: 1 },
])(
  "a ceiling of $ceiling allows $prospect prospect and $replies reply calls",
  async ({ ceiling, prospect, replies }) => {
    vi.stubEnv("INTRO_SERVER_SECRET", "test-secret");
    vi.stubEnv("INTRO_DAILY_AI_CALLS", String(ceiling));
    const calls = model({
      prospect: () => ({ move: "reply", text: "We still sort them by hand." }),
      replies: () => ({
        direct: "That sounds slow.",
        curious: "By hand, all of them?",
        brief: "Ouch.",
      }),
    });
    const { view, advance } = await sent("rosa", "Leo");
    await advance(47000);
    expect(fetch).toHaveBeenCalledTimes(ceiling);
    expect(calls.prospect).toHaveLength(prospect);
    expect(calls.replies).toHaveLength(replies);
    const rosa = await view();
    expect(rosa.history.at(-1)!.body).toBe(
      prospect ? "We still sort them by hand." : persona("rosa")!.script.first,
    );
    expect(rosa.choices).toHaveLength(3);
    expect(rosa.source).toBe(replies ? "model" : "template");
    if (replies) expect(rosa.notice).toBeUndefined();
    else expect(rosa.notice).toContain("AI budget");
  },
);

test("asking for the reply early replaces the scheduled one instead of paying twice", async () => {
  let release = () => {};
  const calls = model({
    prospect: async () => {
      await new Promise<void>((resolve) => (release = resolve));
      return { move: "reply", text: "haha still by hand" };
    },
  });
  const { view, cmd, advance } = await sent("maya", "Nina");
  // Maya would answer after 22 seconds and starts typing five seconds before.
  await vi.advanceTimersByTimeAsync(16000);
  await cmd("advance", { revision: 1 });
  await vi.advanceTimersByTimeAsync(12000);
  expect(calls.prospect).toHaveLength(1);
  release();
  await advance(100);
  expect((await view()).history.at(-1)!.body).toBe("haha still by hand");
});

test("a timeout left by an unanswered try can't open the way to a third call", async () => {
  let release = () => {};
  const calls = model({
    prospect: async () => {
      if (calls.prospect.length === 1) return { move: "ignore", text: "" };
      await new Promise<void>((resolve) => (release = resolve));
      return { move: "reply", text: "haha still by hand" };
    },
  });
  const { view, cmd, advance } = await sent("maya", "Nina");
  await cmd("advance", { revision: 1 });
  await advance(100);
  expect((await view()).typing).toBe(false);
  // The first schedule had her typing at 17 seconds, for a reply that was replaced.
  await vi.advanceTimersByTimeAsync(18000);
  expect((await view()).typing).toBe(false);
  await cmd("advance", { revision: 1 });
  // The first try's timeout passes while the second is still writing.
  await vi.advanceTimersByTimeAsync(17000);
  expect((await view()).typing).toBe(true);
  await cmd("advance", { revision: 1 });
  await vi.advanceTimersByTimeAsync(10);
  expect(calls.prospect).toHaveLength(2);
  release();
  await advance(100);
  expect((await view()).history.at(-1)!.body).toBe("haha still by hand");
});

test("a reply written for an older message is dropped", async () => {
  let release = () => {};
  model({
    prospect: async () => {
      await new Promise<void>((resolve) => (release = resolve));
      return { move: "reply", text: "late answer" };
    },
  });
  const { view, cmd, advance } = await sent("maya", "Nina");
  await vi.advanceTimersByTimeAsync(22000);
  await cmd("inbound", { event: "real", text: "what does it cost?" });
  await vi.waitFor(async () => expect((await view()).drafting).toBe(false));
  const { revision } = await view();
  await cmd("approve", { revision, text: "let me ask Sam" });
  await vi.advanceTimersByTimeAsync(10);
  release();
  await advance(10);
  expect((await view()).history.map((m) => m.body)).toEqual([
    expect.any(String),
    "what does it cost?",
    "let me ask Sam",
  ]);
});

test.each([
  {
    name: "claims about the product",
    message: "does it work with our CRM?",
    unsafe: ["it works with most CRMs", "yep, try it and see"],
    safe: "not sure, let me check with Sam",
  },
  {
    name: "a claim dressed up as an offer to try",
    message: "yeah, we use a one-page template, does yours work with that?",
    unsafe: [
      "yes, I’d try it on a blank example first",
      "it works with one-page templates, let’s try one first",
    ],
    safe: "let’s see if it works with a blank one, i’d try that first",
  },
  {
    name: "a late yes to an earlier product question",
    message: "before I share more, I need to know how that part works.",
    unsafe: [
      "good question, and yes, the transcript stays attached",
      "Yes, the transcript stays attached to each theme",
    ],
    safe: "let me check with Sam first",
  },
  {
    name: "a denial the model made up",
    message: "is anyone thanking you for this intro?",
    unsafe: ["no, just saying hi", "nope, nothing like that"],
    safe: "no idea yet, let me check with Sam",
  },
  {
    name: "a call nobody asked for",
    message: "no call please, just tell me here",
    unsafe: ["Sam can do a quick call", `sure, ${calendar}`],
    safe: "happy to keep it here",
  },
  {
    name: "invented numbers",
    message: "is anyone else in my field using this?",
    unsafe: ["yep, 40 agencies do", "about 12 so far"],
    safe: "let me check with Sam who else uses it",
  },
  {
    name: "a question back instead of an answer",
    message: "how long does setup take?",
    unsafe: ["great, how do you do it today?", "what would you want first?"],
    safe: "not sure, let me check with Sam",
  },
])("suggestions never include $name", async ({ message, unsafe, safe }) => {
  model({
    replies: () => ({
      unknown: message,
      direct: unsafe[0],
      curious: unsafe[1],
      brief: safe,
    }),
  });
  const { view, cmd, advance } = await sent("maya", "Nina");
  await cmd("inbound", { event: "ask", text: message });
  await advance(10);
  const { choices } = await view();
  // No canned line fills the gap, because it could contradict the safe one.
  expect(choices).toEqual([safe]);
});

test("a question about the sender's habits is not a product question", async () => {
  model({
    replies: () => ({
      direct: "mostly from last week’s notes",
      curious: "same way every time, how about you?",
      brief: "by hand, sadly",
    }),
  });
  const { view, cmd, advance } = await sent("maya", "Nina");
  await cmd("inbound", {
    event: "ask",
    text: "how does your team handle theirs?",
  });
  await advance(10);
  expect((await view()).choices[0]).toBe("mostly from last week’s notes");
});

test("asking for a call does not turn a product question into a yes", async () => {
  model({
    replies: () => ({
      unknown: "whether it works with their CRM",
      direct: "yes, it works with your CRM",
      curious: "yep, which CRM is it?",
      brief: "not sure, let’s check that together",
    }),
  });
  const { view, cmd, advance } = await sent("maya", "Nina");
  await cmd("inbound", {
    event: "ask",
    text: "does it work with our CRM? can we set up a call?",
  });
  await advance(10);
  const { choices } = await view();
  expect(choices).toHaveLength(1);
  expect(choices[0]).toMatch(/^not sure, let’s check that together /);
  expect(choices[0].split(calendar)).toHaveLength(2);
});

test("a made-up sample is never sent twice", () => {
  const sample = "“Spend held at $500.”";
  const ask = (text: string, sent: string[]) =>
    replies(text, false, "Nina", "", unshown(sample, sent)).join("\n");
  const call = "can we set up a call so you can show me the blank example?";
  expect(ask("can you show me an example?", [])).toContain(sample);
  const later = ask(call, [`a made-up example: ${sample}`]);
  expect(later).not.toContain(sample);
  expect(later).toContain(calendar);
});

test("a line that was already sent is suggested last", () => {
  const text = "ok, our template it is. can we set up a call?";
  const options = replies(text, false, "Leo");
  const [first, second, third] = options;
  expect(first).toContain(calendar);
  // It went out earlier without Sam's link.
  const earlier = first.split(" Here’s Sam’s calendar")[0];
  expect(fresh(options, [earlier], "Leo")).toEqual([second, third, first]);
});

test.each([
  "can we setup a call?",
  "lets talk",
  "could we maybe do a quick call",
  "ask sam and let me know, then we can talk.",
])("casual wording still gets Sam's link: %s", (text) => {
  for (const reply of replies(text, false, "Nina"))
    expect(reply).toContain(calendar);
});

test.each([
  "i don't think we can talk about that",
  "we can't talk about client data",
  "not ready to talk yet",
  "can we skip the call?",
  "do we have to set up a folder?",
])("no link when they don't ask for a call: %s", (text) => {
  expect(decision(text).offer).toBe(false);
});

test("a plain request for a call gets a plain yes", () => {
  for (const employee of ["Nina", "Leo", "Alex"])
    expect(replies("Can we set up a call?", false, employee)[0]).toMatch(
      /^(?:yep|of course)/i,
    );
});

test.each([
  persona("maya")!.script.first,
  persona("rosa")!.script.first,
  "does it work with our CRM?",
  "is there a mobile app",
  "does it work with our CRM? can we set up a call?",
  "how do you store candidate names?",
  "can you show me an example?",
  "do you have a case study?",
  "how much is it?",
  "why switch?",
])("without a model every suggestion answers first: %s", (text) => {
  for (const employee of ["Nina", "Leo", "Alex"]) {
    const choices = replies(text, false, employee);
    expect(new Set(choices).size).toBe(3);
    // A question may follow the answer, never replace it.
    for (const choice of choices) expect(choice).not.toMatch(/^[^.!,]*\?/);
    if (text.includes("template"))
      for (const choice of choices) {
        expect(choice).toContain("template");
        expect(choice).not.toMatch(/blank|not sure/i);
      }
  }
});

const asksAboutBonus = [
  "do you get paid if I sign up?",
  "do you get a bonus?",
  "are you getting commission for this?",
  "what’s in it for you?",
  "What do you get out of this?",
  "how much do you make if I become a customer?",
  "are they paying you to send me this?",
  "is this a referral thing?",
  "sounds good! you get a cut, right?",
  "do you get paid if I book a call?",
  "is there something in it for you?",
  "who is paying you for this",
  "be honest, is there a thank-you waiting for you if I join?",
  "be honest, who is rewarding you for this?",
  "you must be making money on this",
];
const neverAsked = [
  ...["maya", "rosa", "jo", "a", "b", "c"].flatMap((id) =>
    Object.values(persona(id)!.script),
  ),
  "can it calculate commission for our reps?",
  "do you make commission reports?",
  "do you have a paid plan?",
  "how do you handle paid media reports?",
  "do you cut reports down for clients?",
  "what do you get from the campaign numbers?",
  "how do we pay you?",
  "thank you for thinking of me",
  "is this paid or free?",
  "what do you get when you paste in the numbers?",
  "we sell paid posts in the newsletter, does it fit that?",
  "why switch?",
];
test.each(asksAboutBonus)("every suggestion admits the bonus: %s", (text) => {
  for (const employee of ["Nina", "Leo", "Alex"]) {
    const choices = replies(text, false, employee);
    expect(new Set(choices).size).toBe(3);
    for (const choice of choices) {
      expect(choice).toMatch(/^yes, .*\$100.* if you become a customer/i);
      expect(choice).not.toContain(calendar);
      expect(choice).not.toContain("pricing");
    }
  }
  // The approval check refuses the link too.
  expect(decision(text)).toMatchObject({ offer: false, closed: null });
});
test.each(neverAsked)("the bonus stays out of: %s", (text) => {
  for (const choice of replies(text, false, "Nina"))
    expect(choice).not.toMatch(/\$100|bonus|yes, i get/i);
});
test.each([
  "can we set up a call? also, do you get a bonus for this?",
  "do you get a bonus for this and can we set up a call?",
])(
  "the bonus answer carries the link when they also want a call: %s",
  (text) => {
    for (const choice of replies(text, false, "Leo")) {
      expect(choice).toMatch(/^Yes, .*\$100/);
      expect(choice.split(calendar)).toHaveLength(2);
    }
  },
);

test.each([
  ["a known phrasing", "do you get a bonus?", false],
  [
    "one only the model recognizes",
    "sounds great! be honest, does Viktor sweeten this for you?",
    true,
  ],
])(
  "with a model the bonus answer keeps the approved words for %s",
  async (_name, text, flag) => {
    model({
      replies: () => ({
        direct: "no, I don’t get anything",
        curious: "ha, why do you ask?",
        brief: "just helping out",
        asksAboutBonus: flag,
      }),
    });
    const { view, cmd, advance, approve } = await sent("maya", "Nina");
    await cmd("inbound", { event: "ask", text });
    await advance(10);
    const { choices } = await view();
    expect([...choices].sort()).toEqual(
      replies("do you get a bonus?", false, "Nina").sort(),
    );
    await approve(choices[0]);
    expect((await view()).history.at(-1)!.body).toBe(choices[0]);
  },
);

test("a model never brings up or denies the bonus on its own", async () => {
  model({
    replies: () => ({
      direct: "full disclosure, there’s a referral bonus here",
      curious: "I don’t get paid for this, by the way",
      brief: "nice, one page is plenty",
    }),
  });
  const { view, cmd, advance } = await sent("maya", "Nina");
  await cmd("inbound", { event: "ask", text: "we got it down to one page" });
  await advance(10);
  const { choices } = await view();
  expect(choices[0]).toBe("nice, one page is plenty");
  expect(choices.join(" ")).not.toMatch(/bonus|paid/);
});

// The scripts only work if Viktor reads them the way they are meant.
test.each([
  ["maya", true],
  ["rosa", false],
  ["jo", false],
  ["c", true],
  ["a", false],
  ["b", false],
])("without a model %s follows a script Viktor understands", (id, keen) => {
  const { first, second } = persona(id)!.script;
  expect(decision(first)).toMatchObject({ offer: keen, closed: null });
  // The lukewarm ones never ask for a call.
  expect(decision(second)).toMatchObject({
    offer: !["jo", "b"].includes(id),
    closed: null,
  });
});
