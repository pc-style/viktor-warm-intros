import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { employee } from "./team";
import { brief } from "./handoff";
// What a job title means for us. roles.ts asks the model.
export const level = v.union(
  v.literal("decider"),
  v.literal("lead"),
  v.literal("student"),
  v.literal("other"),
);
// What a prospect's message means, as replies.ts read it with the model.
export const intent = v.object({
  closed: v.union(
    v.literal("Opted out"),
    v.literal("Not interested"),
    v.null(),
  ),
  // The reply may carry the calendar link.
  offer: v.boolean(),
  // They asked for the call in so many words.
  call: v.boolean(),
});
export const person = v.object({
  id: v.string(),
  name: v.string(),
  role: v.string(),
  // Missing when the model couldn't read the title. Then targeting.ts uses its rules.
  level: v.optional(level),
  employee: v.string(),
  company: v.string(),
  workedTogether: v.boolean(),
  shared: v.optional(v.string()),
  signal: v.optional(v.string()),
  lastContactDays: v.optional(v.number()),
  overlapMonths: v.optional(v.number()),
  signalKind: v.optional(
    v.union(v.literal("post"), v.literal("job"), v.literal("hiring")),
  ),
  signalDays: v.optional(v.number()),
  details: v.optional(
    v.object({
      city: v.string(),
      headline: v.string(),
      color: v.string(),
      school: v.string(),
      degree: v.string(),
      previous: v.string(),
      title: v.string(),
      year: v.number(),
      followers: v.string(),
      post: v.string(),
    }),
  ),
  // How the employee knows them, in a sentence.
  met: v.optional(v.string()),
  about: v.optional(v.string()),
  location: v.optional(v.string()),
  suppression: v.optional(
    v.union(
      v.literal("Opted out"),
      v.literal("Already contacted by a teammate"),
    ),
  ),
  facts: v.optional(
    v.object({
      task: v.optional(v.string()),
      sample: v.optional(v.string()),
      example: v.optional(v.string()),
      overview: v.optional(v.string()),
      exclude: v.optional(v.string()),
      industry: v.optional(v.string()),
      headcount: v.optional(v.number()),
    }),
  ),
});
export default defineSchema({
  sessions: defineTable({
    token: v.string(),
    account: v.string(),
    remote: v.boolean(),
    employee: v.optional(employee),
    connected: v.boolean(),
    paused: v.boolean(),
    offset: v.number(),
    timeout: v.boolean(),
    clock: v.optional(
      v.object({ speed: v.number(), anchor: v.number(), started: v.number() }),
    ),
  })
    .index("token", ["token"])
    .index("account", ["account"]),
  // Job titles the model has read, shared by everyone. Titles only, never who holds them.
  roles: defineTable({
    target: v.string(),
    title: v.string(),
    level,
  }).index("title", ["target", "title"]),
  customers: defineTable({ workspace: v.string(), company: v.string() }).index(
    "company",
    ["workspace", "company"],
  ),
  referrals: defineTable({
    session: v.id("sessions"),
    workspace: v.optional(v.string()),
    profile: person,
    reason: v.string(),
    opener: v.string(),
    drafting: v.optional(v.boolean()),
    draftRun: v.optional(v.number()),
    // The prospect is writing. Any new message clears it.
    typing: v.optional(v.boolean()),
    // The scheduled job that writes their next message, so asking sooner can replace it.
    answerJob: v.optional(v.id("_scheduled_functions")),
    source: v.optional(
      v.union(v.literal("model"), v.literal("template"), v.literal("employee")),
    ),
    notice: v.optional(v.string()),
    suggestions: v.optional(v.array(v.string())),
    blocked: v.union(v.string(), v.null()),
    private: v.boolean(),
    due: v.optional(v.number()),
    awaitingPreview: v.optional(v.boolean()),
    offered: v.optional(v.number()),
    revision: v.number(),
    rejected: v.boolean(),
    booked: v.boolean(),
    variant: v.optional(v.union(v.literal("question"), v.literal("example"))),
    reminder: v.optional(v.boolean()),
    won: v.optional(v.boolean()),
    interested: v.optional(v.boolean()),
    ranked: v.optional(v.boolean()),
    linkSent: v.optional(v.boolean()),
    bookedAt: v.optional(v.number()),
    callAt: v.optional(v.number()),
    // Cal.com's ID for the booking, so a repeated webhook changes nothing.
    bookingId: v.optional(v.string()),
    wonAt: v.optional(v.number()),
    paidAt: v.optional(v.number()),
    briefing: v.optional(v.boolean()),
    brief: v.optional(brief),
  })
    .index("owner", ["session", "profile.id"])
    .index("prospect", ["workspace", "profile.id"])
    .index("booked", ["workspace", "bookedAt"])
    .index("call", ["workspace", "callAt"]),
  attempts: defineTable({
    ref: v.id("referrals"),
    session: v.id("sessions"),
    sender: v.string(),
    account: v.string(),
    recipient: v.string(),
    retries: v.optional(v.number()),
    turn: v.number(),
    day: v.optional(v.number()),
    at: v.optional(v.number()),
    body: v.string(),
    status: v.union(
      v.literal("dispatching"),
      v.literal("uncertain"),
      v.literal("sent"),
    ),
  })
    .index("turn", ["ref", "turn"])
    .index("slot", ["account", "day"]),
  ledger: defineTable({ attempt: v.id("attempts"), body: v.string() }).index(
    "attempt",
    ["attempt"],
  ),
  // One row per model call. Labels and numbers only, never visitor text or keys.
  modelCalls: defineTable({
    feature: v.union(
      v.literal("intro"),
      v.literal("reply"),
      v.literal("prospect"),
      v.literal("chat"),
      v.literal("summary"),
      v.literal("role"),
      v.literal("intent"),
    ),
    // ok: the visitor got the model's text. fallback: the model replied, but its
    // text was unusable. limited: a rate or spend limit refused the call.
    // error: the call itself failed.
    outcome: v.union(
      v.literal("ok"),
      v.literal("fallback"),
      v.literal("limited"),
      v.literal("error"),
    ),
    reason: v.optional(v.string()),
    model: v.string(),
    inputTokens: v.number(),
    outputTokens: v.number(),
    // Zero tokens with a cost is a timeout, whose cost is an estimate.
    nanoUSD: v.number(),
    latencyMs: v.number(),
    session: v.string(),
  }).index("outcome", ["outcome"]),
  // Totals per UTC day, updated in the same transaction as each modelCalls row.
  modelDays: defineTable({
    day: v.string(),
    ok: v.number(),
    fallback: v.number(),
    limited: v.number(),
    error: v.number(),
    inputTokens: v.number(),
    outputTokens: v.number(),
    nanoUSD: v.number(),
  }).index("day", ["day"]),
  messages: defineTable({
    ref: v.id("referrals"),
    event: v.string(),
    body: v.string(),
    incoming: v.boolean(),
    at: v.optional(v.number()),
    // Missing until the model has read it, and for good when only the rules did.
    intent: v.optional(intent),
  })
    .index("event", ["ref", "event"])
    .index("chronological", ["ref"]),
  // Everything the demo clock still has to run. `at` is demo time.
  timers: defineTable({
    workspace: v.string(),
    at: v.number(),
    job: v.union(
      v.literal("dispatch"),
      v.literal("respond"),
      v.literal("remind"),
      v.literal("digest"),
      v.literal("recap"),
    ),
    args: v.object({
      ref: v.optional(v.id("referrals")),
      revision: v.optional(v.number()),
      session: v.optional(v.id("sessions")),
    }),
    scheduled: v.optional(v.id("_scheduled_functions")),
  }).index("due", ["workspace", "at"]),
  // What Viktor posts without being asked. `session` is set on direct messages only.
  posts: defineTable({
    workspace: v.string(),
    room: v.union(v.literal("dm"), v.literal("#wins"), v.literal("general")),
    at: v.number(),
    body: v.string(),
    session: v.optional(v.id("sessions")),
    ref: v.optional(v.id("referrals")),
    // The referrals a recap counted, as they stood. Hidden ones drop out when it's read.
    counted: v.optional(
      v.array(
        v.object({
          ref: v.id("referrals"),
          booked: v.boolean(),
          won: v.boolean(),
        }),
      ),
    ),
  })
    .index("workspace", ["workspace", "at"])
    .index("room", ["workspace", "room", "at"])
    .index("ref", ["ref"]),
});
