import { v } from "convex/values";
import type { FunctionReference } from "convex/server";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { demoTime, storyStart } from "./time";

type Session = Doc<"sessions">;
type Timer = Doc<"timers">;

// TOPIC: Demo clock (fast-forward, 60x, skip time, simulated time)
// WHY: A 15-minute wait and a one-a-day limit are too slow to demo. The real rules run on a
// clock we can speed up, so nothing is bypassed. The gateway always uses real time.
export const now = (s: Session) =>
  s.remote
    ? Date.now()
    : demoTime({ offset: s.offset, ...s.clock }, Date.now());

const members = (ctx: MutationCtx, token: string) =>
  ctx.db
    .query("sessions")
    .withIndex("token", (q) => q.eq("token", token))
    .take(100);

// Everyone in a workspace shares one clock, so a teammate who joins later copies it.
export function startClock(team: Session[]) {
  const peer = team.find((m) => m.clock),
    anchor = Date.now(),
    started = peer ? now(peer) : storyStart;
  return {
    offset: started - anchor,
    clock: { speed: peer?.clock?.speed ?? 1, anchor, started },
  };
}

async function setClock(
  ctx: MutationCtx,
  team: Session[],
  at: number,
  speed: number,
) {
  const anchor = Date.now();
  for (const m of team)
    if (m.clock)
      await ctx.db.patch("sessions", m._id, {
        offset: at - anchor,
        clock: { ...m.clock, speed, anchor },
      });
}

const jobs: Record<Timer["job"], FunctionReference<"mutation", "internal">> = {
  dispatch: internal.intros.dispatch,
  respond: internal.intros.respond,
  remind: internal.intros.remind,
  digest: internal.proactive.digest,
  recap: internal.proactive.recap,
};

// Run a job at a demo time. Slack and gateway workspaces have no demo clock, so theirs
// is a plain scheduled function. The rest keep a row that a speed change can reschedule.
export async function later(
  ctx: MutationCtx,
  s: Session,
  at: number,
  job: Timer["job"],
  args: Timer["args"],
) {
  if (!s.clock) {
    await ctx.scheduler.runAfter(Math.max(0, at - now(s)), jobs[job], args);
    return;
  }
  const timer = await ctx.db.insert("timers", {
    workspace: s.token,
    at,
    job,
    args,
  });
  await arm(ctx, s, (await ctx.db.get("timers", timer))!);
}

async function arm(ctx: MutationCtx, s: Session, t: Timer) {
  const wait = Math.ceil(Math.max(0, t.at - now(s)) / s.clock!.speed);
  await ctx.db.patch("timers", t._id, {
    scheduled: await ctx.scheduler.runAfter(wait, internal.clock.fire, {
      timer: t._id,
    }),
  });
}
async function disarm(ctx: MutationCtx, t: Timer) {
  if (!t.scheduled) return;
  const job = await ctx.db.system.get("_scheduled_functions", t.scheduled);
  if (job?.state.kind === "pending") await ctx.scheduler.cancel(t.scheduled);
}
async function rearm(ctx: MutationCtx, token: string) {
  const s = (await members(ctx, token)).find((m) => m.clock);
  if (!s) return;
  const timers = await ctx.db
    .query("timers")
    .withIndex("due", (q) => q.eq("workspace", token))
    .take(500);
  for (const t of timers) {
    await disarm(ctx, t);
    await arm(ctx, s, t);
  }
}

// The clock reads the timer's own time while its job runs. A job that fires late, at 60×
// or behind a skip, still stamps its messages and picks its day as if it ran on time.
async function run(ctx: MutationCtx, t: Timer) {
  await ctx.db.delete("timers", t._id);
  const team = await members(ctx, t.workspace),
    s = team.find((m) => m.clock);
  if (!s) return;
  const at = Math.max(now(s), t.at);
  await setClock(ctx, team, t.at, s.clock!.speed);
  await ctx.runMutation(jobs[t.job], t.args);
  const after = await members(ctx, t.workspace);
  await setClock(ctx, after, at, after.find((m) => m.clock)!.clock!.speed);
}

export const fire = internalMutation({
  args: { timer: v.id("timers") },
  handler: async (ctx, { timer }): Promise<void> => {
    const t = await ctx.db.get("timers", timer);
    if (!t) return;
    await run(ctx, t);
    await rearm(ctx, t.workspace);
  },
});

export async function setSpeed(ctx: MutationCtx, s: Session, speed: number) {
  if (!s.clock || s.clock.speed === speed) return;
  await setClock(ctx, await members(ctx, s.token), now(s), speed);
  await rearm(ctx, s.token);
}

// When the prospect answers next, if they're going to.
export async function nextStep(ctx: MutationCtx, r: Doc<"referrals">) {
  const timers = await ctx.db
    .query("timers")
    .withIndex("due", (q) => q.eq("workspace", r.workspace!))
    .take(500);
  return timers.find(
    (t) =>
      t.job === "respond" &&
      t.args.ref === r._id &&
      t.args.revision === r.revision,
  )?.at;
}

// Play everything due on the way, in order, then land at normal speed.
export async function skipTo(ctx: MutationCtx, s: Session, at: number) {
  for (;;) {
    const t = await ctx.db
      .query("timers")
      .withIndex("due", (q) => q.eq("workspace", s.token).lte("at", at))
      .first();
    if (!t) break;
    await disarm(ctx, t);
    await run(ctx, t);
  }
  const team = await members(ctx, s.token),
    current = now(team.find((m) => m.clock)!);
  await setClock(ctx, team, Math.max(at, current), 1);
  await rearm(ctx, s.token);
}
