import { convexTest } from "convex-test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { afterEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { clockTime, demoTime, weekday } from "../convex/time";
import { viktorMessages } from "../src/lib/dm";

const modules = import.meta.glob([
  "../convex/**/*.ts",
  "!../convex/convex.config.ts",
]);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
type Name = "Nina" | "Leo" | "Alex";
const minute = 60000;

// Tests run at an arbitrary real time. Only demo time may show up in the results.
async function office(real = Date.UTC(2031, 4, 4, 23, 59, 30)) {
  vi.useFakeTimers();
  vi.setSystemTime(real);
  const t = convexTest(schema, modules),
    token = "web:" + crypto.randomUUID();
  rateLimiter.register(t);
  const connect = (employee: Name = "Nina") =>
    t.action(api.provider.connect, { token, employee, demoClock: true });
  const cmd = (op: string, extra: Record<string, unknown> = {}) =>
    t.mutation(api.intros.command, {
      token,
      op,
      employee: "Nina",
      person: "maya",
      ...extra,
    });
  const view = async (employee: Name = "Nina", sales = false) =>
    (await t.query(api.intros.view, { token, employee, sales }))!;
  // Real milliseconds. Follow-up jobs that a job schedules right away get to run too.
  const wait = async (ms: number) => {
    await vi.advanceTimersByTimeAsync(ms);
    for (let i = 0; i < 4; i++) {
      await t.finishInProgressScheduledFunctions();
      await vi.advanceTimersByTimeAsync(1);
    }
    await t.finishInProgressScheduledFunctions();
  };
  const at = async () => {
    const now = demoTime((await view()).timeline!.clock, Date.now());
    return `${weekday(now, "short")} ${clockTime(now)}`;
  };
  const contact = async (id: string, employee: Name = "Nina") =>
    (await view(employee)).contacts.find((c) => c.profile.id === id)!;
  const open = async (id = "maya", employee: Name = "Nina") =>
    cmd("previewed", {
      employee,
      person: id,
      text: (await contact(id, employee)).opener,
    });
  const skip = async (employee: Name = "Nina") => {
    const next = (await view(employee)).timeline!.next!;
    await cmd("until", { employee, text: String(next.at) });
    await wait(5);
    return next.kind;
  };
  // Everyone else leaves the queue, so the network's size doesn't matter.
  const only = async (...people: string[]) => {
    for (const c of (await view()).contacts)
      if (!c.blocked && !people.includes(c.profile.id))
        await cmd("skip", { person: c.profile.id });
  };
  const answer = async (pick = 0) => {
    const c = await contact("maya");
    await cmd("approve", { revision: c.revision, text: c.choices[pick] });
    await wait(5);
  };
  const posts = async (room: string, employee: Name = "Nina") =>
    (await view(employee))
      .timeline!.posts.filter((p) => p.room === room)
      .map((p) => `${weekday(p.at, "short")} ${clockTime(p.at)} ${p.body}`);
  const stamps = async (id: string, employee: Name = "Nina") =>
    (await contact(id, employee)).history.map(
      (m) => `${weekday(m.at!, "short")} ${clockTime(m.at!)}`,
    );
  await connect();
  return {
    ...{ t, token, connect, cmd, view, wait, at, contact, open, skip, answer },
    ...{ only, posts, stamps },
  };
}

// TOPIC: Test for the demo clock (60x, fast-forward, veto window)
// WHY: Speeding up mid-wait must not shorten or restart the 15 minutes.
test("changing speed keeps the time already served, and 60× stops when a reply needs the employee", async () => {
  const { cmd, open, wait, at, contact, view, stamps } = await office();
  expect(await at()).toBe("Thu 10:20 AM");
  await open();
  await wait(5 * minute);
  expect(await at()).toBe("Thu 10:25 AM");
  // Ten of fifteen minutes are left: ten seconds at 60×.
  await cmd("speed", { text: "60" });
  await wait(9800);
  expect((await contact("maya")).revision).toBe(0);
  await wait(300);
  expect((await contact("maya")).revision).toBe(1);
  expect((await view()).timeline!.clock.speed).toBe(60);
  await wait(22000);
  expect(await stamps("maya")).toEqual(["Thu 10:35 AM", "Thu 10:57 AM"]);
  expect((await view()).timeline!.clock.speed).toBe(1);
  await wait(10 * minute);
  expect(await at()).toBe("Thu 11:07 AM");
  await expect(cmd("speed", { text: "600" })).rejects.toThrow();
});

test("slowing down mid-window pushes a send back instead of letting the fast timer fire", async () => {
  const { cmd, open, wait, contact } = await office();
  await open();
  await cmd("speed", { text: "60" });
  await wait(10000);
  await cmd("speed", { text: "1" });
  await wait(4 * minute);
  expect((await contact("maya")).revision).toBe(0);
  await wait(minute);
  expect((await contact("maya")).revision).toBe(1);
});

test("skip plays one visible event at a time, from the first intro to the weekly recap", async () => {
  const demo = await office(),
    { cmd, only, open, skip, answer, wait, at } = demo,
    { posts, stamps, view, contact } = demo;
  await only("maya", "jo");
  await open();
  const sent = (await view()).timeline!.next!;
  expect(await skip()).toBe("send");
  // Neither a second click on the same button nor a made-up time moves the clock.
  await cmd("until", { text: String(sent.at) });
  await cmd("until", { text: String(sent.at + 7 * 24 * 60 * minute) });
  expect(await at()).toBe("Thu 10:35 AM");
  expect((await contact("jo")).awaitingPreview).toBeFalsy();

  expect(await skip()).toBe("reply");
  expect(await at()).toBe("Thu 10:57 AM");
  expect(await skip()).toBe("nudge");
  expect(await posts("dm")).toEqual([
    "Thu 2:57 PM Maya has been waiting on you since 10:57 AM. I’d send Sam’s calendar while it’s still fresh.",
  ]);
  await answer();
  expect(await skip()).toBe("booking");
  expect(await posts("#wins")).toEqual([
    "Thu 3:35 PM Maya Chen from Northline just booked a call with Sam. Nina made the intro.",
  ]);
  expect((await stamps("maya")).at(-1)).toBe("Thu 2:57 PM");

  expect(await skip()).toBe("digest");
  expect((await posts("dm")).at(-1)).toBe(
    "Fri 9:00 AM Morning, Nina. I’d introduce Jo Morris at Sparrow today. After Jo, your queue is empty.",
  );
  await open("jo");
  expect(await skip()).toBe("send");
  expect(await skip()).toBe("reply");
  // Maya's intro went out at 10:35 AM on Thursday, so Jo's waits a full day.
  expect(await stamps("jo")).toEqual(["Fri 10:35 AM", "Fri 12:01 PM"]);

  await cmd("convert");
  const signed = await contact("maya");
  expect([signed.bookedAt!, signed.wonAt!].map(clockTime)).toEqual([
    "3:35 PM",
    "12:01 PM",
  ]);
  expect(await skip()).toBe("recap");
  const recap = (await view("Nina")).timeline!.posts.at(-1)!;
  expect(`${weekday(recap.at)} ${clockTime(recap.at)}`).toBe("Friday 4:00 PM");
  expect(recap.board).toEqual([
    { employee: "Nina", sent: 2, booked: 1, won: 1 },
  ]);
  expect(recap.body).toContain("Haven’t connected LinkedIn yet?");
  // Nobody is left to introduce or answer and the numbers haven't moved, so Viktor stays quiet.
  await cmd("inbound", {
    person: "jo",
    text: "No thanks, please remove me.",
    event: "no",
  });
  expect((await view()).timeline!.next).toBeNull();
  const quiet = (await view()).timeline!.posts.length;
  await cmd("speed", { text: "60" });
  await wait((14 * 24 * 60 * minute) / 60);
  expect((await view()).timeline!.posts).toHaveLength(quiet);
});

test("the jump, advance and book commands move the demo clock too", async () => {
  const { cmd, open, wait, answer, stamps, at, contact } = await office();
  const command = async (op: string, extra = {}) => {
    await cmd(op, extra);
    await wait(5);
  };
  await open();
  await cmd("speed", { text: "60" });
  await command("jump");
  await command("advance", { revision: 1 });
  await answer();
  await command("book");
  expect(await stamps("maya")).toEqual([
    "Thu 10:35 AM",
    "Thu 10:57 AM",
    "Thu 10:57 AM",
  ]);
  expect(clockTime((await contact("maya")).bookedAt!)).toBe("11:35 AM");
  expect(await at()).toBe("Thu 11:35 AM");
});

test.each([
  // [minutes until Nina opens Maya's draft, Maya's send, Jo's send]
  [384, "Thu 4:59 PM", "Fri 4:59 PM"],
  [385, "Fri 9:00 AM", "Mon 9:15 AM"],
])(
  "a draft opened %i minutes in sends in office hours, a day before the next one",
  async (minutes, first, second) => {
    const { cmd, open, wait, skip, stamps, contact, posts } = await office();
    await cmd("speed", { text: "60" });
    await wait((minutes * minute) / 60);
    await cmd("speed", { text: "1" });
    await open();
    expect(await skip()).toBe(first.startsWith("Fri") ? "digest" : "send");
    expect((await stamps("maya"))[0]).toBe(first);
    expect((await contact("jo")).awaitingPreview).toBeFalsy();
    // Nina ignores Maya's reply. The next morning's digest brings Jo either way.
    while (!(await contact("jo")).awaitingPreview) await skip();
    await open("jo");
    while (!(await contact("jo")).revision) await skip();
    expect((await stamps("jo"))[0]).toBe(second);
    expect((await posts("dm")).filter((p) => p.includes("Jo"))).toHaveLength(1);
  },
);

test("a draft opened on a Saturday waits for Monday", async () => {
  const { cmd, open, wait, skip, at, stamps } = await office();
  expect(await skip()).toBe("digest");
  await cmd("speed", { text: "60" });
  await wait(26 * minute);
  expect(await at()).toBe("Sat 11:00 AM");
  await cmd("speed", { text: "1" });
  await open();
  expect(await skip()).toBe("digest");
  expect(await stamps("maya")).toEqual(["Mon 9:00 AM"]);
});

test("skipping today's intro before it goes out brings the next person right away", async () => {
  const { cmd, open, contact } = await office();
  await open();
  await cmd("skip");
  expect((await contact("jo")).awaitingPreview).toBe(true);
});

test("the DM adds a message for every event and never rewrites an earlier one", async () => {
  const { cmd, only, open, skip, answer, view } = await office();
  await only("maya", "jo");
  const read = async () => {
    const { contacts, timeline } = (await view())!;
    const posts = timeline!.posts.filter((p) => p.room === "dm");
    return viktorMessages(contacts, posts).map(
      (m) => `${weekday(m.at, "short")} ${clockTime(m.at)} ${m.text}`,
    );
  };
  await open();
  let before = await read();
  const grows = async () => {
    const after = await read();
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after.length).toBeGreaterThan(before.length);
    before = after;
  };
  for (const step of ["send", "reply", "nudge", "", "booking", "digest"]) {
    if (step) expect(await skip()).toBe(step);
    else await answer();
    await grows();
  }
  await cmd("convert");
  await grows();
  expect(before).toEqual([
    "Thu 10:20 AM I drafted a note to Maya.",
    "Thu 10:35 AM Sent to Maya from your LinkedIn. If there’s a reply, you’ll see it here.",
    "Thu 10:57 AM Maya replied.",
    "Thu 2:57 PM Maya has been waiting on you since 10:57 AM. I’d send Sam’s calendar while it’s still fresh.",
    "Thu 2:57 PM Sent your reply with Sam’s booking link. Waiting for Maya to pick a time.",
    "Thu 3:35 PM Maya booked a call with Sam for Fri, Jan 15, 2:30 PM London time. He’ll take it from here.",
    "Fri 9:00 AM Morning, Nina. I’d introduce Jo Morris at Sparrow today. After Jo, your queue is empty.",
    "Fri 9:00 AM I drafted a note to Jo.",
    "Fri 9:00 AM Northline signed up. That’s $100 in demo credit for you.",
  ]);
});

test("weekends pass without a digest and an unopened draft waits for Monday", async () => {
  const { open, skip, answer, posts, contact } = await office();
  await open();
  for (const step of ["send", "reply"]) expect(await skip()).toBe(step);
  await answer();
  expect(await skip()).toBe("booking");
  expect(await skip()).toBe("digest");
  expect(await skip()).toBe("recap");
  expect(await skip()).toBe("digest");
  expect((await posts("dm")).map((p) => p.slice(0, 11))).toEqual([
    "Fri 9:00 AM",
    "Mon 9:00 AM",
  ]);
  const jo = await contact("jo");
  expect(jo.revision).toBe(0);
  // Monday's digest mentions Jo again, but her draft stays where Friday's put it.
  expect(weekday(jo.offered!)).toBe("Friday");
});

test("a recap counts an intro that went out earlier in the same skip", async () => {
  const { connect, open, skip, wait, view, stamps } = await office();
  expect(await skip()).toBe("digest");
  await connect("Leo");
  await wait(5);
  await open("rosa", "Leo");
  // Nina skips the weekend. Rosa's intro is the week's only news, and its receipt arrives
  // after the skip has already played Friday's recap.
  expect(await skip()).toBe("digest");
  expect(await stamps("rosa", "Leo")).toEqual(["Fri 9:15 AM", "Fri 10:02 AM"]);
  const recaps = (await view()).timeline!.posts.filter((p) => p.board);
  expect(recaps.map((p) => p.board)).toEqual([
    [
      { employee: "Leo", sent: 1, booked: 0, won: 0 },
      { employee: "Nina", sent: 0, booked: 0, won: 0 },
    ],
  ]);
});

test("skipping past a teammate's events runs them at their own time and day", async () => {
  const { connect, cmd, only, open, skip, wait, stamps, posts, view } =
    await office();
  await only();
  await connect("Leo");
  await wait(2 * minute);
  await open("rosa", "Leo");
  // Nina has nothing left, so her next event is Friday's recap. Rosa answers on the way.
  await cmd("speed", { text: "60" });
  await wait(15100);
  const recap = (await view("Nina")).timeline!.next!;
  expect(recap.kind).toBe("recap");
  await skip("Nina");
  expect(await stamps("rosa", "Leo")).toEqual(["Thu 10:37 AM", "Thu 11:24 AM"]);
  expect((await posts("dm", "Leo")).map((p) => p.slice(0, 11))).toEqual([
    "Thu 3:24 PM",
    "Fri 9:00 AM",
  ]);
  expect(await posts("dm", "Nina")).toEqual([]);
  const at = async (e: Name) =>
    demoTime((await view(e)).timeline!.clock, Date.now());
  expect(await at("Leo")).toBe(await at("Nina"));
});

test("coworkers only see shared threads in #wins and the recap, even ones hidden afterwards", async () => {
  const { connect, cmd, only, open, skip, answer, wait, view } = await office();
  // Leo reads the channels. He joined after Nina and has sent nothing.
  await connect("Leo");
  await wait(5);
  const seen = async () => {
    const feed = (await view("Leo")).timeline!.posts;
    return {
      wins: feed.filter((p) => p.room === "#wins").length,
      nina: feed
        .filter((p) => p.board)
        .map((p) => p.board!.find((b) => b.employee === "Nina")),
    };
  };
  await only("maya");
  await open();
  while ((await skip()) !== "recap");
  const counted = { employee: "Nina", sent: 1, booked: 0, won: 0 };
  expect(await seen()).toEqual({ wins: 0, nina: [counted] });
  await cmd("private");
  expect(await seen()).toEqual({ wins: 0, nina: [{ ...counted, sent: 0 }] });
  await cmd("share");
  expect(await seen()).toEqual({ wins: 0, nina: [counted] });

  // A booking is news. An old recap keeps the numbers it was posted with.
  await answer();
  expect(await skip()).toBe("booking");
  expect(await seen()).toEqual({ wins: 1, nina: [counted] });
  expect((await view()).timeline!.next!.kind).toBe("recap");

  await cmd("disconnect");
  expect(await seen()).toEqual({ wins: 0, nina: [undefined] });
});

test("a referral booked while private is never announced, even when shared later", async () => {
  const { cmd, only, open, skip, answer, posts, view } = await office();
  await only("maya");
  await open();
  await cmd("private");
  await skip();
  await skip();
  await answer();
  await skip();
  // Nothing is shared, so there is no recap to wait for either.
  expect((await view()).timeline!.next).toBeNull();
  await cmd("share");
  expect(await posts("#wins")).toEqual([]);
  expect((await view("Nina", true)).timeline!.posts).toEqual([]);
});

test("someone who hasn't connected shares the clock but can't skip a teammate's events", async () => {
  const { cmd, open, view } = await office();
  await open();
  expect((await view()).timeline!.next!.kind).toBe("send");
  const leo = (await view("Leo", true)).timeline!;
  expect(leo.clock).toEqual((await view()).timeline!.clock);
  expect(leo.next).toBeNull();
  await cmd("disconnect");
  expect((await view("Nina", true)).timeline!.next).toBeNull();
});

test("lost receipts and pauses keep the shared clock straight", async () => {
  const { cmd, open, wait, at, contact, view } = await office();
  await open();
  await cmd("timeout");
  await wait(5);
  expect(await at()).toBe("Thu 10:35 AM");
  expect((await contact("maya")).pending).toBe("uncertain");
  await wait(5 * minute);
  // The receipt turned up later, but Maya got the message at 10:35.
  const c = await contact("maya");
  expect(clockTime(c.history[0].at!)).toBe("10:35 AM");
  expect((await view()).timeline!.next).toMatchObject({ kind: "reply" });

  const paused = await office();
  await paused.open();
  await paused.cmd("pause");
  expect((await paused.view()).timeline!.next).toBeNull();
  await paused.cmd("resume");
  await paused.open();
  expect((await paused.view()).timeline!.next!.kind).toBe("send");
});

test("a disconnected workspace stops posting and a reconnected one starts again", async () => {
  const { t, connect, cmd, wait } = await office();
  const timers = () => t.run((ctx) => ctx.db.query("timers").take(20));
  await cmd("disconnect");
  await wait(8 * 24 * 60 * minute);
  expect(await timers()).toEqual([]);
  await connect();
  expect((await timers()).map((r) => r.job).sort()).toEqual([
    "digest",
    "recap",
  ]);
});

// Stands in for the model. Requests are told apart by the fields they ask for.
function model(prospect: { move: string; text: string }[], opener: string) {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  let slow: Promise<void> | undefined;
  const fetch = vi.fn(async (_url: string, options: RequestInit) => {
    const { properties } = JSON.parse(String(options.body)).output_config.format
      .schema;
    if (properties.move) await slow;
    const value = properties.move
      ? prospect.shift()
      : properties.drafts && !properties.direct
        ? { drafts: [opener] }
        : undefined;
    if (!value) return new Response(null, { status: 400 });
    return Response.json({
      stop_reason: "end_turn",
      content: [{ type: "text", text: JSON.stringify(value) }],
      usage: { input_tokens: 700, output_tokens: 40 },
    });
  });
  vi.stubGlobal("fetch", fetch);
  // Holds the prospect's next answers back until the returned function runs.
  return () => {
    let release = () => {};
    slow = new Promise((done) => (release = done));
    return release;
  };
}

test("a model's answer keeps the time it was due, and a skip can't run past it", async () => {
  const hold = model(
    [
      { move: "meet", text: "love it, can we set up a call?" },
      { move: "book", text: "" },
    ],
    "",
  );
  const { t, token, cmd, only, open, wait, skip, at, view, ...rest } =
    await office();
  const { contact, stamps, posts } = rest;
  await wait(5);
  await only("maya");
  await wait(5);
  await open();
  await cmd("speed", { text: "60" });
  await wait(15000);
  await wait(5);
  expect(await stamps("maya")).toEqual(["Thu 10:35 AM"]);
  // Viktor reads the demo clock in chat, also while it runs fast.
  await wait(10000);
  await t.action(api.drafting.ask, {
    token,
    employee: "Nina",
    focus: "maya",
    recent: [],
    message: "is that a good time to write her?",
  });
  const request = JSON.parse(String(vi.mocked(fetch).mock.lastCall![1]!.body));
  const state = JSON.parse(request.messages[0].content[0].text);
  expect(clockTime(Date.parse(state.now))).toBe("10:45 AM");
  const release = hold();
  await cmd("until", { text: String((await view()).timeline!.next!.at) });
  await vi.advanceTimersByTimeAsync(5);
  // She is typing. Nothing else can be skipped to, not even with a stale click.
  expect((await contact("maya")).typing).toBe(true);
  expect((await view()).timeline!.next).toBeNull();
  const digest = Date.UTC(2027, 0, 15, 9);
  await cmd("until", { text: String(digest) });
  await vi.advanceTimersByTimeAsync(9 * 1000);
  expect(await at()).toBe("Thu 10:57 AM");
  release();
  await wait(5);
  expect((await contact("maya")).typing).toBe(false);
  expect(await stamps("maya")).toEqual(["Thu 10:35 AM", "Thu 10:57 AM"]);

  const c = await contact("maya");
  await cmd("approve", { revision: c.revision, text: c.choices[0] });
  await wait(5);
  const booking = (await view()).timeline!.next!;
  expect(booking.kind).toBe("booking");
  await skip();
  await wait(5);
  // Her booking and Viktor's post share the time she booked, not when the model finished.
  expect((await contact("maya")).bookedAt).toBe(booking.at);
  expect(await posts("#wins")).toHaveLength(1);
  expect((await view()).timeline!.posts.at(-1)!.at).toBe(booking.at);
});
