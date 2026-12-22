import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { employee } from "./team";
import { brief } from "./handoff";
export const person = v.object({
  id: v.string(),
  name: v.string(),
  role: v.string(),
  employee: v.string(),
  company: v.string(),
  workedTogether: v.boolean(),
  shared: v.optional(v.string()),
  signal: v.optional(v.string()),
  lastContactDays: v.optional(v.number()),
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
  })
    .index("token", ["token"])
    .index("account", ["account"]),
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
    source: v.optional(v.union(v.literal("model"), v.literal("template"))),
    notice: v.optional(v.string()),
    suggestions: v.optional(v.array(v.string())),
    blocked: v.union(v.string(), v.null()),
    private: v.boolean(),
    due: v.optional(v.number()),
    awaitingPreview: v.optional(v.boolean()),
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
  messages: defineTable({
    ref: v.id("referrals"),
    event: v.string(),
    body: v.string(),
    incoming: v.boolean(),
  })
    .index("event", ["ref", "event"])
    .index("chronological", ["ref"]),
});
