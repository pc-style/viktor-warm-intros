import { v } from "convex/values";
import { z } from "zod";
import { action, internalAction, internalQuery } from "./_generated/server";
import { api, internal } from "./_generated/api";
import { suggest, type Suggestion } from "./assistant";
import { introPrompt, reviewIntro, type Facts } from "./voice";
import { generateJSON } from "./model";
import { demoTime } from "./time";
import { recordUsage, refused } from "./usage";

const turn = {
  ref: v.id("referrals"),
  revision: v.number(),
  run: v.optional(v.number()),
};
export const ask = action({
  args: {
    secret: v.optional(v.string()),
    ip: v.optional(v.string()),
    token: v.string(),
    employee: v.string(),
    focus: v.string(),
    recent: v.array(v.string()),
    message: v.string(),
  },
  handler: async (
    ctx,
    { secret, ip, token, employee, focus, recent, message },
  ): Promise<Suggestion> => {
    const state = await ctx.runQuery(api.intros.view, {
      secret,
      token,
      employee,
      sales: false,
    });
    if (
      !state?.connected ||
      state.contacts.length > 100 ||
      message.length > 1200 ||
      recent.length > 12 ||
      recent.some((t) => t.length > 800)
    )
      throw Error("Invalid conversation");
    await ctx.runMutation(internal.limits.throttleAnswer, { token, ip });
    const person = state.contacts.find((c) => c.profile.id === focus);
    const started = Date.now();
    const { data, usage, error } = await suggest(
      employee,
      state.contacts,
      state.paused,
      // At 60× the offset keeps moving, so read it at the moment of the question.
      state.timeline
        ? demoTime(state.timeline.clock, Date.now()) - Date.now()
        : state.offset,
      person?.profile.name ?? "",
      recent,
      message,
      () => ctx.runMutation(internal.limits.reserveAnswer, { token }),
    );
    // A plain command such as "pause" made no model call, so there is nothing to log.
    if (usage)
      await recordUsage(ctx, {
        feature: "chat",
        session: token,
        ...(error === "limited"
          ? refused()
          : { usage, error, latencyMs: Date.now() - started }),
      });
    return data;
  },
});
export const context = internalQuery({
  args: turn,
  handler: async (ctx, { ref, revision }) => {
    const r = await ctx.db.get("referrals", ref);
    if (
      !r?.drafting ||
      r.revision !== revision ||
      r.blocked ||
      !(await ctx.db.get("sessions", r.session))?.connected
    )
      return null;
    const { name, company, role, about, details, signal } = r.profile;
    return {
      // A credential, for usage logs only. Never put it in a prompt.
      session: r.workspace ?? r.session,
      employee: r.profile.employee,
      variant: r.variant,
      capability: r.profile.facts!.example!,
      facts: {
        prospect: { name, company, role, about },
        memory: r.profile.shared ?? null,
        latest: details?.post ?? signal ?? null,
      },
    };
  },
});

// TOPIC: Writing the intro (first message, opener, AI draft, generate)
// WHY: The model writes only the personal part. The greeting and the line about Viktor come from
// our own code.
// Several drafts per call, so one weak line doesn't cost the whole intro.
export async function writeIntro(
  employee: string,
  facts: Facts,
  capability: string,
  variant?: "question" | "example",
) {
  const { data, usage, error } = await generateJSON({
    ...introPrompt(employee, facts, capability, variant),
    schema: z.object({ drafts: z.array(z.string()).min(1) }),
    maxTokens: 4000,
    effort: "medium",
  });
  const reviewed = (data?.drafts ?? []).map((draft) =>
    reviewIntro(employee, draft, facts, capability, variant),
  );
  return { reviewed, usage, error };
}

// Writes the opener. Once a prospect answers, replies.ts takes over.
export const generate = internalAction({
  args: turn,
  handler: async (ctx, args): Promise<void> => {
    const found = await ctx.runQuery(internal.drafting.context, args);
    if (!found) return;
    const { session, employee, facts, capability, variant } = found;
    const notice = await ctx.runMutation(internal.limits.reserveDraft, {
      ref: args.ref,
    });
    if (notice) {
      await recordUsage(ctx, { feature: "intro", session, ...refused() });
      await ctx.runMutation(internal.intros.saveDrafts, {
        ...args,
        drafts: [],
        notice,
      });
      return;
    }
    const started = Date.now();
    const { reviewed, usage, error } = await writeIntro(
      employee,
      facts,
      capability,
      variant,
    );
    const pick = reviewed.find((r) => !r.problems.length);
    if (!pick) {
      const why = error ?? reviewed.map((r) => r.problems.join("+")).join(", ");
      console.warn(`Intro draft failed (${why}); using template`);
    }
    await recordUsage(ctx, {
      feature: "intro",
      session,
      usage,
      error: pick ? null : (error ?? "invalid_draft"),
      latencyMs: Date.now() - started,
    });
    await ctx.runMutation(internal.intros.saveDrafts, {
      ...args,
      drafts: pick ? [pick.text] : [],
    });
  },
});
