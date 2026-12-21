import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import schema from "../convex/schema";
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
  await Promise.all([cmd("connect"), cmd("connect")]);
  return { t, token, cmd, view, advance, ledger };
}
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
  await advance(10);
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
  vi.stubEnv("INTRO_MODEL_URL", "http://model.test");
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
  await cmd("private");
  expect(await view(true)).toEqual([]);
});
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

test.each(["gpt-6.3-astra", "gpt-6.2-sol"])(
  "%s drafts via Responses without sending credentials to the local model",
  async (model) => {
    vi.stubEnv("INTRO_OPENAI_KEY", "test-only");
    vi.stubEnv(
      "INTRO_OPENAI_MODEL",
      model === "gpt-6.2-sol" ? undefined : model,
    );
    vi.stubEnv("INTRO_MODEL_URL", "http://model.test");
    const send = vi.fn(async (_url: string, _options: RequestInit) =>
      Response.json({
        status: "completed",
        output: [
          { type: "reasoning" },
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: JSON.stringify({
                  drafts: ["how do you choose what makes the cut?"],
                }),
              },
            ],
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", send);
    const { view, advance, ledger } = await setup("slack:");
    await advance(25);
    expect(send).toHaveBeenCalledTimes(2);
    for (const [url, opts] of send.mock.calls) {
      expect(url).toBe("https://api.openai.com/v1/responses");
      expect(opts).toMatchObject({
        redirect: "error",
        headers: { Authorization: "Bearer test-only" },
      });
      expect(JSON.parse(String(opts.body))).toMatchObject({
        model,
        store: false,
        text: { format: { type: "json_schema", strict: true } },
      });
      expect(String(opts.body)).not.toContain("slack:");
    }
    expect((await view())[0]).toMatchObject({
      source: "model",
      awaitingPreview: true,
    });
    expect(await ledger()).toHaveLength(0);
  },
);

test("model uses only this prospect and sender, preserves the preview and drops stale replies", async () => {
  vi.stubEnv("INTRO_MODEL_URL", "http://model.test");
  const inputs: any[] = [];
  vi.stubGlobal("fetch", async (_url: string, options: RequestInit) => {
    const input = JSON.parse(
      JSON.parse(String(options.body)).messages[1].content,
    );
    inputs.push({
      ...input,
      style: JSON.parse(String(options.body)).messages[0].content,
    });
    const drafts = input.history?.length
      ? [2, 0, 1]
      : ["How do you prepare your Friday updates?"];
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ drafts }) } }],
    });
  });
  const { view, cmd, advance, t, ledger } = await setup();
  expect((await view())[0].due).toBeUndefined();
  await advance(50);
  const [maya] = await view();
  expect(maya.source).toBe("model");
  expect(maya.opener).toContain(
    "hey Maya! how do you prepare your Friday updates?",
  );
  expect(inputs).toHaveLength(2);
  const input = inputs.find((i) => i.prospect.name === "Maya Chen");
  expect(input.style).toContain("lowercase");
  expect(input.prospect.about).toContain("Friday");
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
  expect(inputs).toHaveLength(3);
  expect(await view(true)).toMatchObject([
    { status: "Opted out", choices: [] },
  ]);
  await expect(
    cmd("approve", { revision: 4, text: "One more thing" }),
  ).rejects.toThrow();
});

test("unsafe model links fall back to the preview and cannot replace it later", async () => {
  vi.stubEnv("INTRO_MODEL_URL", "http://model.test");
  vi.stubGlobal("fetch", async () =>
    Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({ drafts: ["How about evil.example?"] }),
          },
        },
      ],
    }),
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
    if (text.includes("names")) expect(options[0]).toContain("check");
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
  expect(await ledger()).toHaveLength(1);
  expect((await view(true))[0].profile.employee).toBe("Leo");
});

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
