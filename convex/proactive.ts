import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { later, now, setSpeed, skipTo } from "./clock";
import { priority } from "./targeting";
import { employees } from "./team";
import { clockTime, nextAt, storyEnd, weekdays } from "./time";

type Session = Doc<"sessions">;
type Referral = Doc<"referrals">;
const friday = [5];
const owner = (s: Session) => s.employee ?? "Nina";
const first = (r: Referral) => r.profile.name.split(" ")[0];
const list = (names: string[]) =>
  names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
    : (names[0] ?? "");
const referrals = (ctx: QueryCtx, s: Session) =>
  ctx.db
    .query("referrals")
    .withIndex("owner", (q) => q.eq("session", s._id))
    .take(500);
const lastMessage = (ctx: QueryCtx, r: Referral) =>
  ctx.db
    .query("messages")
    .withIndex("chronological", (q) => q.eq("ref", r._id))
    .order("desc")
    .first();
const opening = (ctx: QueryCtx, r: Referral) =>
  ctx.db
    .query("attempts")
    .withIndex("turn", (q) => q.eq("ref", r._id))
    .first();

// Who Viktor would introduce next, and who is waiting on the employee.
async function agenda(ctx: QueryCtx, s: Session) {
  const queue: Referral[] = [],
    waiting: Referral[] = [];
  for (const r of await referrals(ctx, s)) {
    if (r.blocked || r.booked || r.profile.employee !== owner(s)) continue;
    if (r.revision) {
      if (!r.rejected && (await lastMessage(ctx, r))?.incoming) waiting.push(r);
    } else if (!s.paused && !(await opening(ctx, r))) queue.push(r);
  }
  queue.sort((a, b) => priority(b.profile) - priority(a.profile));
  return { queue, waiting };
}

// The only rule for what coworkers can see.
const shared = (r: Referral, s?: Session | null) =>
  !!s?.connected && !r.private && r.revision > 0;

type Counted = NonNullable<Doc<"posts">["counted"]>;
const team = (ctx: QueryCtx, workspace: string) =>
  ctx.db
    .query("sessions")
    .withIndex("token", (q) => q.eq("token", workspace))
    .take(100);

// The leaderboard as it stood at `at`, without anything that has been hidden since.
async function leaderboard(
  ctx: QueryCtx,
  workspace: string,
  counted: Counted,
  at: number,
) {
  const board = [];
  for (const m of await team(ctx, workspace)) {
    if (!m.connected || (m.clock?.started ?? 0) > at) continue;
    const mine = [];
    for (const c of counted) {
      const r = await ctx.db.get("referrals", c.ref);
      if (r?.session === m._id && shared(r, m)) mine.push(c);
    }
    board.push({
      employee: owner(m),
      sent: mine.length,
      booked: mine.filter((c) => c.booked).length,
      won: mine.filter((c) => c.won).length,
    });
  }
  return board.sort(
    (a, b) => b.won - a.won || b.booked - a.booked || b.sent - a.sent,
  );
}

async function standings(ctx: QueryCtx, s: Session) {
  const counted: Counted = [];
  for (const m of await team(ctx, s.token))
    for (const r of await referrals(ctx, m)) {
      // A skip can reach the recap before an intro sent on the way has its receipt. Count
      // it now. The leaderboard shows it once the receipt is in.
      const sending = !r.revision && !r.blocked && (await opening(ctx, r));
      if (shared(sending ? { ...r, revision: 1 } : r, m))
        counted.push({ ref: r._id, booked: r.booked, won: !!r.won });
    }
  const previous = await ctx.db
    .query("posts")
    .withIndex("room", (q) => q.eq("workspace", s.token).eq("room", "general"))
    .order("desc")
    .first();
  const changed = counted.some(
    (c) =>
      !previous?.counted?.some(
        (p) => p.ref === c.ref && p.booked === c.booked && p.won === c.won,
      ),
  );
  return { counted, changed };
}

// The next thing that will visibly happen for this employee. Superseded timers don't count.
async function upcoming(ctx: QueryCtx, s: Session) {
  const timers = await ctx.db
    .query("timers")
    .withIndex("due", (q) => q.eq("workspace", s.token))
    .take(500);
  for (const { at, job, args } of timers) {
    if (job === "recap") {
      if ((await standings(ctx, s)).changed) return { at, kind: "recap" };
      continue;
    }
    if (job === "digest") {
      if (args.session !== s._id) continue;
      const { queue, waiting } = await agenda(ctx, s);
      const person = (queue[0] ?? waiting[0])?.profile.id;
      if (person) return { at, kind: "digest", person };
      continue;
    }
    const r = await ctx.db.get("referrals", args.ref!);
    if (r?.session !== s._id || r.blocked || r.booked) continue;
    const person = r.profile.id;
    if (job === "dispatch" && r.due === at && !s.paused)
      return { at, kind: "send", person };
    if (r.revision !== args.revision) continue;
    if (job === "simulate")
      return { at, kind: r.linkSent ? "booking" : "reply", person };
    if (job === "remind" && !r.rejected) return { at, kind: "nudge", person };
  }
  return null;
}

// `viewer` is missing for someone who hasn't connected. They share the clock and the
// channels, but nobody's direct messages.
export async function timeline(
  ctx: QueryCtx,
  members: Session[],
  viewer: Session | undefined,
  sales: boolean,
) {
  const s = viewer ?? members[0];
  if (!s?.clock) return null;
  const { started, ...clock } = s.clock;
  const first = await ctx.db
    .query("timers")
    .withIndex("due", (q) => q.eq("workspace", s.token))
    .first();
  const recent = sales
    ? []
    : await ctx.db
        .query("posts")
        .withIndex("workspace", (q) => q.eq("workspace", s.token))
        .order("desc")
        .take(100);
  const posts = [];
  for (const p of recent.reverse()) {
    if (p.session && p.session !== viewer?._id) continue;
    const r = p.ref && (await ctx.db.get("referrals", p.ref));
    if (
      p.room !== "dm" &&
      r &&
      !shared(r, await ctx.db.get("sessions", r.session))
    )
      continue;
    const { _id, room, at, body, counted } = p;
    const board = counted && (await leaderboard(ctx, s.token, counted, p.at));
    posts.push({ _id, room, at, body, board, person: r?.profile.id });
  }
  return {
    clock: { ...clock, offset: s.offset },
    due: first?.at,
    started,
    next: viewer?.connected ? await upcoming(ctx, viewer) : null,
    posts,
  };
}

// `until` names the event the employee saw. If it already happened, don't skip past the next.
export async function control(
  ctx: MutationCtx,
  s: Session,
  op: string,
  value: number,
) {
  if (!s.clock) throw new ConvexError("No demo clock");
  if (op === "speed") {
    if (value !== 1 && value !== 60) throw new ConvexError("Unknown speed");
    return setSpeed(ctx, s, value);
  }
  const next = await upcoming(ctx, s);
  if (next?.at === value) await skipTo(ctx, s, value);
}

// Fast-forward stops when the employee has something to act on. At 60× a 15-minute veto
// would be over in 15 seconds.
export const needsYou = (ctx: MutationCtx, s: Session) => setSpeed(ctx, s, 1);

export async function startRoutine(ctx: MutationCtx, s: Session) {
  if (!s.clock) return;
  const timers = await ctx.db
    .query("timers")
    .withIndex("due", (q) => q.eq("workspace", s.token))
    .take(500);
  if (!timers.some((t) => t.job === "digest" && t.args.session === s._id))
    await later(ctx, s, nextAt(now(s), 9, weekdays), "digest", {
      session: s._id,
    });
  if (!timers.some((t) => t.job === "recap"))
    await later(ctx, s, nextAt(now(s), 16, friday), "recap", {
      session: s._id,
    });
}

// Every post is a template. It states a few facts once, so a model would only spend the
// demo's budget to say the same thing.
const post = (
  ctx: MutationCtx,
  s: Session,
  message: Pick<Doc<"posts">, "room" | "body" | "ref" | "counted">,
) =>
  ctx.db.insert("posts", {
    ...message,
    workspace: s.token,
    at: now(s),
    ...(message.room === "dm" ? { session: s._id } : {}),
  });

export const digest = internalMutation({
  args: { session: v.id("sessions") },
  handler: async (ctx, { session }): Promise<void> => {
    const s = await ctx.db.get("sessions", session);
    if (!s?.connected) return;
    const at = now(s);
    if (at < storyEnd)
      await later(ctx, s, nextAt(at, 9, weekdays), "digest", { session });
    const { queue, waiting } = await agenda(ctx, s),
      next = queue[0];
    if (!next && !waiting.length) return;
    const names = waiting.map(first);
    await post(ctx, s, {
      room: "dm",
      ref: (next ?? waiting[0])._id,
      body: [
        `Morning, ${owner(s)}.`,
        next
          ? `I’d introduce ${next.profile.name} at ${next.profile.company} today.`
          : "Nobody new to introduce today.",
        names.length
          ? `${list(names)} ${names.length > 1 ? "are" : "is"} still waiting on your reply.`
          : queue.length === 1
            ? `After ${first(next)}, your queue is empty.`
            : "",
      ]
        .filter(Boolean)
        .join(" "),
    });
    // Today's draft follows the digest. Opening it starts the veto window.
    if (next && !next.due && !next.drafting)
      await ctx.db.patch("referrals", next._id, {
        awaitingPreview: true,
        offered: next.offered ?? now(s),
      });
    await needsYou(ctx, s);
  },
});

export async function nudge(ctx: MutationCtx, s: Session, r: Referral) {
  const since = clockTime((await lastMessage(ctx, r))?.at ?? now(s));
  await post(ctx, s, {
    room: "dm",
    ref: r._id,
    body: `${first(r)} has been waiting on you since ${since}. ${
      r.interested
        ? "I’d send Sam’s calendar while it’s still fresh."
        : "I’d go with the first reply I drafted."
    }`,
  });
  await needsYou(ctx, s);
}

export async function celebrate(ctx: MutationCtx, s: Session, r: Referral) {
  if (!s.clock || !shared(r, s)) return;
  await post(ctx, s, {
    room: "#wins",
    ref: r._id,
    body: `${r.profile.name} from ${r.profile.company} just booked a call with Sam. ${owner(s)} made the intro.`,
  });
}

export const recap = internalMutation({
  args: { session: v.id("sessions") },
  handler: async (ctx, { session }): Promise<void> => {
    const s = (await ctx.db.get("sessions", session))!;
    const connected = (await team(ctx, s.token)).filter((m) => m.connected);
    if (!connected.length) return;
    const at = now(s);
    if (at < storyEnd)
      await later(ctx, s, nextAt(at, 16, friday), "recap", { session });
    const { counted, changed } = await standings(ctx, s);
    if (!changed) return;
    const missing = employees.filter(
      (e) => !connected.some((m) => owner(m) === e),
    );
    await post(ctx, s, {
      room: "general",
      counted,
      body: [
        "Here’s where our warm intros stand.",
        missing.length &&
          `${list(missing)}, connect LinkedIn above and I’ll find your first one.`,
      ]
        .filter(Boolean)
        .join(" "),
    });
  },
});
