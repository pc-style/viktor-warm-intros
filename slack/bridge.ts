import { randomUUID, createHash } from "node:crypto";
import { api } from "../convex/_generated/api.js";
import type { DatabaseSync } from "node:sqlite";
import type {
  FunctionReturnType,
  FunctionArgs,
  FunctionReference,
} from "convex/server";
type Call<F extends FunctionReference<any>> = (
  fn: F,
  args: FunctionArgs<F>,
) => Promise<FunctionReturnType<F>>;
type Backend = {
  query: Call<typeof api.intros.view>;
  mutation: Call<typeof api.intros.command>;
  action: Call<typeof api.provider.connect> & Call<typeof api.drafting.ask>;
};
import type { WebClient } from "@slack/web-api";
export type Contact = NonNullable<
  FunctionReturnType<typeof api.intros.view>
>["contacts"][number];
type Slack = {
  chat: Pick<WebClient["chat"], "postMessage">;
  views: Pick<WebClient["views"], "open">;
};

const plain = (text: string) => ({ type: "plain_text" as const, text });
const section = (text: string) => ({
  type: "section" as const,
  text: plain(text),
});
const actions = (...elements: ReturnType<typeof button>[]) => ({
  type: "actions" as const,
  elements,
});
const version = (c: Contact) =>
  createHash("sha256").update(c.opener).digest("hex");
const needed = "Sam needs this thread for the call. Hide it anyway?";
const button = (label: string, op: string, c?: Contact, draft?: string) => ({
  type: "button" as const,
  text: plain(label),
  action_id: `intro_${op}`,
  value: JSON.stringify(c ? [c._id, c.revision, version(c), draft] : []),
});
export const welcome = [
  section(
    "Earn $100 for every customer you introduce to Viktor. Think of a former teammate writing Friday reports or sorting through interview notes. I’ll find people I can help, draft the intro and let Sam take the call.",
  ),
  section(
    "I’ll DM each draft at least 15 minutes before it sends automatically, at most one a day. Skip anyone or pause anytime. You approve replies. Sales sees sent threads unless you mark them private. This pilot uses fictional accounts and simulated commissions.",
  ),
  actions(button("Connect demo LinkedIn", "connect")),
];

const kept = (c: Contact) =>
  `${c.profile.name} has a call booked with Sam, so I can’t hide the thread from him.`;
function card(c: Contact) {
  const p = c.profile;
  const who = `${p.name} · ${p.role} at ${p.company}`;
  const privacy = {
    ...button(
      c.private ? "Share with Sales" : "Keep private",
      c.private ? "share" : "private",
      c,
    ),
    ...(c.linkSent && !c.private && !c.blocked
      ? {
          confirm: {
            title: plain("Keep private"),
            text: plain(needed),
            confirm: plain("Hide from Sales"),
            deny: plain("Cancel"),
          },
        }
      : {}),
  };
  // Sam works from the thread once a call is booked, so it can't be hidden then.
  const footer = c.booked && !c.private ? [] : [actions(privacy)];
  if (c.blocked)
    return [
      section(
        `${who}\n${c.history.at(-1)?.body ?? ""}\n${c.blocked}. No more outreach.`,
      ),
      ...footer,
    ];
  if (c.booked)
    return [
      section(
        `${p.name} booked a simulated call with Sam. He’ll take it from here.`,
      ),
      ...footer,
    ];
  if (!c.revision)
    return [
      section(`${p.name} at ${p.company} caught my eye. Here’s what I’d say:`),
      section(c.opener),
      section(`Why ${p.name.split(" ")[0]}: ${c.reason}`),
      section(
        c.due
          ? "This is the scheduled draft. You can still change it or skip it."
          : "You have at least 15 minutes to change this before I send it on demo LinkedIn. One intro a day, max. How does it sound?",
      ),
      actions(
        button("Skip", "skip", c),
        button("Edit", "edit", c),
        button("Profile", "profile", c),
        privacy,
        button("Pause intros", "pause"),
        button("Why these people?", "why"),
      ),
    ];
  if (c.rejected)
    return [
      section(`${who}\nDrafts rejected. Nothing sent.`),
      actions(button("Review again", "restore", c)),
    ];
  if (c.choices.length)
    return [
      section(
        `${c.reminder ? "It’s been four hours. I’m still holding your reply.\n" : ""}${p.name} wrote back:\n“${c.history.at(-1)!.body}”\n\n${c.ending ? "I’d introduce Sam here." : "I’d go with the first one."} I’ll wait for your approval.`,
      ),
      ...c.choices.map((text, i) => ({
        ...section(text),
        accessory: button(`Send ${i + 1}`, `send${i}`, c),
      })),
      actions(
        button("Edit reply", "edit", c),
        button("Reject", "reject", c),
        button("Profile", "profile", c),
        privacy,
      ),
    ];
  return [
    section(`${p.name} · Sent on demo LinkedIn\n${c.history.at(-1)!.body}`),
    actions(privacy),
  ];
}

// Slack caps a modal at 100 blocks and a section at 3,000 characters.
function whyBlocks(contacts: Contact[]) {
  const ruledOut = contacts.filter((c) => c.blocked && !c.revision);
  const picked = contacts
    .filter((c) => !ruledOut.includes(c))
    .sort((a, b) => b.why.score - a.why.score);
  const more = (n: number) => (n > 0 ? [section(`And ${n} more.`)] : []);
  return [
    ...picked
      .slice(0, 20)
      .map((c) =>
        section(
          [
            `${c.profile.name} · ${c.profile.company} · ${c.why.score}/100`,
            ...c.why.factors.map(
              (f) => `${f.label} ${f.points}/${f.max}: ${f.detail}`,
            ),
          ]
            .join("\n")
            .slice(0, 3000),
        ),
      ),
    ...more(picked.length - 20),
    ...(ruledOut.length ? [section("Ruled out")] : []),
    ...ruledOut
      .slice(0, 50)
      .map((c) =>
        section(`${c.profile.name}: ${c.why.excluded}.`.slice(0, 3000)),
      ),
    ...more(ruledOut.length - 50),
  ];
}

// The workspace capability and Slack IDs stay in the single Socket Mode worker.
// They never appear in a block, modal, URL, or simulated LinkedIn message.
export function bridge(
  db: DatabaseSync,
  team: string,
  convex: Backend,
  slack: Slack,
  salesIds: string[] = [],
) {
  db.exec(`CREATE TABLE IF NOT EXISTS teams(team TEXT PRIMARY KEY,token TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS context(team TEXT,user TEXT,thread TEXT,focus TEXT,recent TEXT,PRIMARY KEY(team,user,thread));
    CREATE TABLE IF NOT EXISTS members(team TEXT,user TEXT,employee TEXT,PRIMARY KEY(team,user),UNIQUE(team,employee));
    CREATE TABLE IF NOT EXISTS notices(team TEXT,user TEXT,ref TEXT,state TEXT,PRIMARY KEY(team,user,ref));`);
  db.prepare("INSERT OR IGNORE INTO teams VALUES (?,?)").run(
    team,
    "slack:" + randomUUID(),
  );
  const { token } = db
    .prepare("SELECT token FROM teams WHERE team=?")
    .get(team) as { token: string };
  const secret = process.env.INTRO_SERVER_SECRET;
  const members = () =>
    db.prepare("SELECT user,employee FROM members WHERE team=?").all(team) as {
      user: string;
      employee: string;
    }[];
  const find = (user: string) =>
    members().find((m) => m.user === user)?.employee;
  const remember = (
    user: string,
    thread: string,
    focus: string,
    recent: string[] = [],
  ) =>
    db
      .prepare("INSERT OR REPLACE INTO context VALUES (?,?,?,?,?)")
      .run(team, user, thread, focus, JSON.stringify(recent.slice(-12)));
  const post = (
    user: string,
    blocks: ReturnType<typeof card>,
    thread_ts?: string,
  ) =>
    slack.chat.postMessage({
      channel: user,
      thread_ts: thread_ts || undefined,
      text: blocks[0].type === "section" ? blocks[0].text.text : "Warm Intros",
      blocks,
      mrkdwn: false,
      unfurl_links: false,
      unfurl_media: false,
    });
  const say = (user: string, text: string) => post(user, [section(text)]);
  const view = (employee: string, sales = false) =>
    convex.query(api.intros.view, { secret, token, employee, sales });
  const cmd = (employee: string, op: string, c?: Contact, text?: string) =>
    convex.mutation(api.intros.command, {
      secret,
      token,
      employee,
      op,
      person: c?.profile.id,
      revision: c?.revision,
      original: op === "edit" ? c?.opener : undefined,
      text,
    });
  async function sync() {
    for (const { user, employee } of members()) {
      try {
        const state = await view(employee);
        if (!state?.connected) continue;
        for (const c of state.contacts) {
          if (
            c.drafting ||
            c.pending ||
            (!c.revision && (c.blocked || state.paused || !c.awaitingPreview))
          )
            continue;
          const key = [team, user, c._id];
          const stamp = JSON.stringify([
            c.revision,
            c.status,
            c.reminder ?? false,
          ]);
          const previous = db
            .prepare(
              "SELECT state FROM notices WHERE team=? AND user=? AND ref=?",
            )
            .get(...key);
          if (c.revision && stamp === previous?.state) continue;
          const notice = await post(user, card(c));
          remember(user, "", c.profile.name);
          if (notice.ts) remember(user, notice.ts, c.profile.name);
          if (!c.revision) await cmd(employee, "previewed", c, c.opener);
          db.prepare("INSERT OR REPLACE INTO notices VALUES (?,?,?,?)").run(
            ...key,
            stamp,
          );
        }
      } catch {
        console.warn(
          "Could not sync a Slack inbox. Retrying on the next tick.",
        );
      }
    }
  }
  async function handle(
    user: string,
    op: string,
    value = "[]",
    trigger = "",
    text = "",
    thread = "",
  ) {
    const reply = (message: string) => post(user, [section(message)], thread);
    let employee = find(user);
    if (op === "connect") {
      if (!employee) {
        employee = ["Nina", "Leo", "Alex"].find(
          (e) => !members().some((m) => m.employee === e),
        );
        if (!employee) return say(user, "All three demo accounts are in use.");
        db.prepare("INSERT INTO members VALUES (?,?,?)").run(
          team,
          user,
          employee,
        );
      }
      const connected = (await view(employee))?.connected;
      if (!connected)
        await convex.action(api.provider.connect, { secret, employee, token });
      return say(
        user,
        connected
          ? `You’re already connected as ${employee}. Want to see who’s next?`
          : `On it. I’ll check ${employee}’s demo connections against the customer list and look for people you’ve actually worked with. I’ll bring you the first draft here before anything goes out.`,
      );
    }
    if (op === "message" && /^inbox$/i.test(text) && salesIds.includes(user)) {
      const shared = await view(employee ?? "Nina", true);
      return post(
        user,
        shared?.contacts.length
          ? shared.contacts.flatMap((c) => [
              section(
                `${c.profile.name} · ${c.profile.company} via ${c.profile.employee} · ${c.status}\n` +
                  c.history
                    .map(
                      (m) =>
                        `${m.incoming ? c.profile.name : c.profile.employee}: ${m.body}`,
                    )
                    .join("\n")
                    .slice(-2200),
              ),
              ...c.choices.map((t, i) => section(`${i + 1}. ${t}`)),
            ])
          : [section("No shared introductions yet.")],
      );
    }
    if (!employee) return post(user, welcome);
    const state = await view(employee);
    if (!state?.connected) return post(user, welcome);
    const [id, rev, hash, proposal] = JSON.parse(value);
    let c = state.contacts.find(
      (row) => row._id === id && row.revision === rev,
    );
    if (id && (!c || (hash && hash !== version(c))))
      return say(
        user,
        "That draft is out of date. DM “status” for the latest.",
      );
    if (op === "message") {
      const q = text.trim().toLowerCase().replace(/[’]/g, "'");
      const matches = state.contacts.filter((r) =>
        q.split(/[^a-z]+/).includes(r.profile.name.split(" ")[0].toLowerCase()),
      );
      c = matches.length === 1 ? matches[0] : undefined;
      const ruledOut = state.contacts.filter(
        (r) => r.blocked && r.blocked !== "Skipped" && !r.revision,
      );
      const context = db
        .prepare(
          "SELECT focus,recent FROM context WHERE team=? AND user=? AND thread=?",
        )
        .get(team, user, thread);
      const focus =
        c ?? state.contacts.find((r) => r.profile.name === context?.focus);
      if (
        q === "status" ||
        /^(who's next|what's next|what's pending)\??$/.test(q)
      )
        return post(
          user,
          [
            section(
              `${employee} · ${state.paused ? "Paused" : "Connected"}\n` +
                state.contacts
                  .filter((r) => !ruledOut.includes(r))
                  .map(
                    (r) =>
                      `${r.profile.name}: ${r.status}${r.due && !state.paused ? ` in ${Math.max(1, Math.ceil((r.due - state.offset - Date.now()) / 60000))} min` : ""}${r.private ? " · private" : ""}`,
                  )
                  .join("\n") +
                (ruledOut.length ? `\n${ruledOut.length} ruled out` : ""),
            ),
            actions(
              button(
                state.paused ? "Resume" : "Pause",
                state.paused ? "resume" : "pause",
              ),
              button("Disconnect", "disconnect"),
            ),
          ],
          thread,
        );
      if (/^(pause|resume)( intros| outreach)?[.!]?$/.test(q))
        op = q.startsWith("pause") ? "pause" : "resume";
      else if (
        c &&
        /^(?:please )?(?:skip|(?:don't|do not) (?:contact|message|reach out to)) (\w+)\b/.exec(
          q,
        )?.[1] === c.profile.name.split(" ")[0].toLowerCase()
      )
        op = "skip";
      else if (c && /^profile\b/.test(q)) op = "profile";
      else if (c && /^fast forward \w+[.!]?$/.test(q)) op = "jump";
      else if (
        c &&
        /^(show|review) \w+[?.!]?$/.test(q) &&
        !c.pending &&
        !c.drafting &&
        !c.blocked &&
        (c.due || c.revision)
      )
        return post(user, card(c), thread);
      else {
        const recent: string[] = JSON.parse(String(context?.recent ?? "[]"));
        // Convex holds the model key, so the worker never needs one. Its HTTP
        // client has no timeout, so stop waiting here.
        const result = await Promise.race([
          convex.action(api.drafting.ask, {
            secret,
            token,
            employee,
            focus: focus?.profile.id ?? "",
            recent,
            message: text.slice(0, 1200),
          }),
          new Promise<null>((resolve) => setTimeout(resolve, 25000, null)),
        ]).catch(() => null);
        const latest = await view(employee);
        if (!latest?.connected) return;
        const target =
          c ??
          state.contacts.find((r) => r.profile.name === result?.person) ??
          (!result?.person ? focus : undefined);
        const single = result?.intent === "rewrite" && target;
        if (
          latest.paused !== state.paused ||
          (!single && latest.contacts.length !== state.contacts.length) ||
          (single ? [single] : state.contacts).some((before) => {
            const row = latest.contacts.find((r) => r._id === before._id);
            return (
              !row ||
              before.revision !== row.revision ||
              before.status !== row.status ||
              before.opener !== row.opener ||
              before.private !== row.private
            );
          })
        )
          return reply(
            "Your queue changed while I was looking. Ask me again and I’ll use the latest version.",
          );
        if (!result)
          return post(
            user,
            [
              section(
                focus
                  ? `${focus.profile.name}: ${focus.status}. ${focus.reason}`
                  : "I couldn’t check that just now. Nothing changed.",
              ),
              actions(button("Pause intros", "pause")),
            ],
            thread,
          );
        if (result.intent === "pause")
          return post(
            user,
            [
              section(
                "Pause all new intros? You can still reply to anyone who’s written back.",
              ),
              actions(button("Pause intros", "pause")),
            ],
            thread,
          );
        if (result.intent === "resume")
          return post(
            user,
            [
              section(
                "Start new intros again? You’ll get a fresh 15 minutes on the next one.",
              ),
              actions(button("Resume intros", "resume")),
            ],
            thread,
          );
        if (result.intent === "unskip" && target?.blocked === "Skipped")
          return post(
            user,
            [
              section(`Put ${target.profile.name} back in your queue?`),
              actions(button("Undo skip", "unskip", target)),
            ],
            thread,
          );
        if (result.intent === "answer" && result.text) {
          remember(user, thread, target?.profile.name ?? "", [
            ...recent,
            text.slice(0, 400),
            result.text,
          ]);
          return reply(result.text);
        }
        if (!target || matches.length > 1)
          return reply("Which person did you mean?");
        const name = target.profile.name;
        if (result.intent === "private")
          return target.private
            ? reply(`${name} is already private.`)
            : target.booked
              ? reply(kept(target))
              : post(
                  user,
                  [
                    section(
                      `${target.linkSent && !target.blocked ? needed : `Hide ${name} from the Sales inbox?`} This won’t recall anything already shared.`,
                    ),
                    actions(button("Keep private", "private", target)),
                  ],
                  thread,
                );
        if (result.intent === "share")
          return target.private
            ? post(
                user,
                [
                  section(`Let Sales see ${name}’s thread once it’s sent?`),
                  actions(button("Share with Sales", "share", target)),
                ],
                thread,
              )
            : reply(
                `${name} isn’t private, so Sales sees the thread once it’s sent.`,
              );
        if (
          result.intent === "skip" &&
          !target.revision &&
          !target.blocked &&
          !target.pending
        )
          return post(
            user,
            [
              section(
                `Skip ${name}? The intro is still in your queue until you confirm.`,
              ),
              actions(button("Skip", "skip", target)),
            ],
            thread,
          );
        if (
          target.pending ||
          target.drafting ||
          target.blocked ||
          (!target.revision && !target.due)
        )
          return reply(`${name}: ${target.status}. ${target.reason}`);
        if (
          result.intent === "rewrite" &&
          result.text &&
          (target.due || target.choices.length)
        ) {
          if (result.text === (target.choices[0] ?? target.opener))
            return post(
              user,
              [
                section(
                  `I didn’t come up with a different version for ${name}. ${target.due ? "The original is still scheduled." : "I’m still holding the reply."}`,
                ),
                actions(
                  button("Edit draft", "edit", target),
                  ...(target.due ? [button("Skip", "skip", target)] : []),
                ),
              ],
              thread,
            );
          remember(user, thread, name, [
            ...recent,
            text.slice(0, 400),
            `[draft you proposed for ${name}] ${result.text}`.slice(0, 800),
          ]);
          return post(
            user,
            [
              section(
                `${result.note || `For ${name}, I’d try:`}\n\n${result.text}\n\n${target.due ? "The original is still scheduled until you save this version." : "Nothing goes out until you approve."}`,
              ),
              actions(
                button("Review draft", "edit", target, result.text),
                ...(target.due ? [button("Skip", "skip", target)] : []),
              ),
            ],
            thread,
          );
        }
        return post(user, card(target), thread);
      }
    }
    if (op === "why")
      return slack.views.open({
        trigger_id: trigger,
        view: {
          type: "modal",
          title: plain("Why these people?"),
          close: plain("Close"),
          blocks: whyBlocks(state.contacts),
        },
      });
    if (op === "profile" && c) {
      const p = c.profile;
      remember(user, thread, p.name);
      return reply(
        [
          `${p.name} · ${p.role} at ${p.company}`,
          p.facts?.overview,
          p.about,
          p.details?.post,
          c.reason,
        ]
          .filter(Boolean)
          .join("\n\n"),
      );
    }
    if (op === "edit" && c && (c.due || c.choices.length))
      return slack.views.open({
        trigger_id: trigger,
        view: {
          type: "modal",
          callback_id: "intro_save",
          private_metadata: value,
          title: plain(c.revision ? "Edit reply" : "Edit introduction"),
          submit: plain(c.revision ? "Approve and send" : "Save draft"),
          blocks: [
            {
              type: "input",
              block_id: "copy",
              label: plain(c.profile.name),
              element: {
                type: "plain_text_input",
                action_id: "body",
                multiline: true,
                max_length: 1000,
                initial_value: proposal ?? c.choices[0] ?? c.opener,
              },
            },
          ],
        },
      });
    if (op === "private" && c?.booked && !c.private) return reply(kept(c));
    if (op === "save" && c) op = c.revision ? "approve" : "edit";
    if (/^send[012]$/.test(op) && c) {
      text = c.choices[Number(op.at(-1))];
      op = "approve";
    }
    const next = state.contacts.find(
      (r) => r !== c && !r.blocked && !r.revision && !r.pending,
    );
    const feedback = {
      pause: "New intros paused. You can still answer existing threads.",
      resume: "Resumed. I’ll send fresh previews.",
      disconnect: "Disconnected. No new introductions will go out.",
      skip: `I’ll leave ${c?.profile.name} out.${next ? ` Next up: ${next.profile.name}.` : ""}`,
      unskip: `${c?.profile.name} is back in your queue.`,
      private:
        "Hidden from the Sales inbox. Earlier Slack snapshots can’t be recalled.",
      share: "Shared with Sales.",
      jump: "Advancing the demo clock.",
      approve: "",
      edit: "",
      reject: "",
      restore: "",
    };
    if (
      !Object.hasOwn(feedback, op) ||
      (!c && !["pause", "resume", "disconnect"].includes(op))
    )
      return;
    await cmd(employee, op, c, text);
    if (op === "disconnect")
      db.prepare("DELETE FROM context WHERE team=? AND user=?").run(team, user);
    const response = feedback[op as keyof typeof feedback];
    if (op === "skip")
      await post(
        user,
        [section(response), actions(button("Undo", "unskip", c))],
        thread,
      );
    else if (response) await reply(response);
  }
  return { sync, handle, say };
}
