import { v } from "convex/values";
import { DAY, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { modelEnabled } from "./model";
import { guarded } from "./provider";

// TOPIC: Rate limits (abuse, spam, throttle, per visitor, per network)
// WHY: Resetting the demo makes a new session, so limits also follow the network address.
// A backend on your own machine has no limits.
// Windows start at midnight UTC, which is when the notices below say they reset.
const daily = { kind: "fixed window", period: DAY, start: 0 } as const;
export const limiter = new RateLimiter(components.rateLimiter, {
  sessionOps: { kind: "token bucket", rate: 12, period: MINUTE, capacity: 20 },
  // Resetting the demo starts a new session, so the network has limits too.
  ipOps: { kind: "token bucket", rate: 40, period: MINUTE, capacity: 60 },
  ipDay: { ...daily, rate: 300 },
  sessionCalls: { ...daily, rate: 40 },
  // Per network only. A shared limit would let a stranger lock the admin out.
  wrongPasswords: { kind: "token bucket", rate: 5, period: 15 * MINUTE },
});
const notices = {
  off: "AI is switched off for this demo right now, so I’m working from templates. Everything else still works.",
  session:
    "You’ve used today’s AI drafts for this session, so I’m working from templates. Everything else still works.",
  everyone:
    "This demo’s shared AI budget is used up for today, so I’m working from templates until midnight UTC. Everything else still works.",
};

// Commands that ask the model for a draft or a summary, make a prospect reply within
// seconds, or start other background work. Skipping someone drafts whoever is next, and
// moving the clock plays whatever was due on the way.
export const costly = [
  "inbound",
  "approve",
  "advance",
  "jump",
  "timeout",
  "redraft",
  "skip",
  "unskip",
  "customer",
  "convert",
  "resume",
  "share",
  "check",
  "book",
  "remind",
  "until",
  "speed",
];

/** Refuses a caller that is starting model work too quickly. */
export async function throttle(ctx: MutationCtx, token: string, ip = token) {
  if (!guarded()) return;
  await limiter.limit(ctx, "sessionOps", { key: token, throws: true });
  await limiter.limit(ctx, "ipOps", { key: ip, throws: true });
  await limiter.limit(ctx, "ipDay", { key: ip, throws: true });
}

// TOPIC: AI budget (cost control, daily cap, spending limit, INTRO_DAILY_AI_CALLS)
// WHY: A public demo can be scripted by strangers. Each call is reserved before it is made, and
// a spent budget falls back to templates, so the demo keeps working.
// Takes one model call from the budget, or returns what to tell the visitor instead.
// Nothing is refunded: a call that times out reports no usage but may still be billed.
async function spend(ctx: MutationCtx, token: string) {
  if (!guarded()) return;
  // No key or the kill switch: no call will be made, so there is nothing to spend.
  if (!modelEnabled()) return notices.off;
  // Check the session first, so an exhausted one can't drain everyone's budget.
  if (!(await limiter.check(ctx, "sessionCalls", { key: token })).ok)
    return notices.session;
  // A ceiling below one, or one that isn't a number, allows no calls.
  const rate = Number(process.env.INTRO_DAILY_AI_CALLS ?? 2000);
  if (!(rate >= 1)) return notices.everyone;
  // Everyone shares this counter. Shards keep a flood of calls from blocking other visitors.
  const shards = Math.min(10, Math.ceil(rate / 100));
  const config = { ...daily, rate, shards };
  const { ok } = await limiter.limit(ctx, "dailyCalls", { config });
  if (!ok) return notices.everyone;
  // Charged last, so a refused call doesn't count against the session.
  await limiter.limit(ctx, "sessionCalls", { key: token });
}

// Chat throttles every message, but a plain command such as "pause" needs no model call
// and must work on a spent budget, so the reservation is separate.
export const throttleAnswer = internalMutation({
  args: { token: v.string(), ip: v.optional(v.string()) },
  handler: (ctx, { token, ip }) => throttle(ctx, token, ip),
});
// Every action that calls the model reserves the call here first. A returned notice
// means the caller must use a template.
export const reserveAnswer = internalMutation({
  args: { token: v.string() },
  handler: (ctx, { token }) => spend(ctx, token),
});
export const reserveDraft = internalMutation({
  args: { ref: v.id("referrals") },
  handler: async (ctx, { ref }) => {
    const { session } = (await ctx.db.get("referrals", ref))!;
    return spend(ctx, (await ctx.db.get("sessions", session))!.token);
  },
});
