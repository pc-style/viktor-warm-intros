import { v, type Infer } from "convex/values";
import {
  internalMutation,
  mutation,
  type ActionCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import { limiter } from "./limits";
import { modelEnabled, type ModelError, type Usage } from "./model";
import { requireServer } from "./provider";
import schema from "./schema";

const call = schema.tables.modelCalls.validator;
type Call = Infer<typeof call>;

const sha256 = async (text: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
    ),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");

// TOPIC: AI cost tracking (usage, tokens, price, spend, /admin)
// WHY: Every call is priced and logged without visitor text, so we can see what the demo costs
// and how often it falls back.
// Haiku 5.5 list price in nano-dollars per token ($0.10 per million = 100).
// Integers keep daily sums exact. A prompt over 100,000 tokens pays five times
// as much for the whole request, so price each call before adding it up.
// https://platform.claude.com/docs/en/about-claude/pricing (checked 2026-12-21)
const nanoUSD = ({ inputTokens, outputTokens }: Usage) =>
  (inputTokens > 100_000 ? 5 : 1) * (100 * inputTokens + 500 * outputTokens);

// Anthropic may bill a call we stopped waiting for but never tells us its usage.
// Assume the largest prompt and output cap the app sends, so spend errs high.
const timedOut: Usage = { inputTokens: 12000, outputTokens: 4000 };

/**
 * Records one finished model call for /admin. Call it from the action once you
 * know whether the visitor got the model's text:
 *
 *   const started = Date.now();
 *   const { data, usage, error } = await generateJSON(...);
 *   await recordUsage(ctx, {
 *     feature: "chat", session: token, usage, error,
 *     latencyMs: Date.now() - started,
 *   });
 *
 * `session` is the raw workspace token, hashed here before it is stored. Never
 * put it in a prompt. `error` is generateJSON's code, "invalid_draft" when our
 * own checks rejected the text, or "limited" when our own limits refused the
 * call. A failed write only logs a warning. It never breaks the visitor's request.
 */
export async function recordUsage(
  ctx: Pick<ActionCtx, "runMutation">,
  {
    feature,
    session,
    usage,
    latencyMs,
    error,
  }: Pick<Call, "feature" | "session" | "latencyMs"> & {
    usage: Usage;
    error: ModelError | "invalid_draft" | "limited" | null;
  },
): Promise<void> {
  if (error === "disabled") return;
  const outcome = !error
    ? "ok"
    : error === "limited" || error === "http_429"
      ? "limited"
      : error === "timeout" || error === "network" || error.startsWith("http_")
        ? "error"
        : "fallback";
  try {
    await ctx.runMutation(internal.usage.record, {
      feature,
      outcome,
      reason: error ?? undefined,
      model: "claude-haiku-5-5",
      ...usage,
      nanoUSD: nanoUSD(error === "timeout" ? timedOut : usage),
      latencyMs,
      session: (await sha256(session)).slice(0, 16),
    });
  } catch {
    console.warn("Model usage was not recorded");
  }
}

/**
 * What to record when our own budget refused a call, which never reached Anthropic.
 * With the model switched off there was no call to refuse, so nothing is logged.
 */
export const refused = () => ({
  usage: { inputTokens: 0, outputTokens: 0 },
  error: modelEnabled() ? ("limited" as const) : ("disabled" as const),
  latencyMs: 0,
});

const totals = (ctx: QueryCtx, day: string) =>
  ctx.db
    .query("modelDays")
    .withIndex("day", (q) => q.eq("day", day))
    .unique();

export const record = internalMutation({
  args: call.fields,
  handler: async (ctx, args) => {
    await ctx.db.insert("modelCalls", args);
    const day = new Date().toISOString().slice(0, 10);
    const existing = await totals(ctx, day);
    const sum = existing ?? {
      day,
      ok: 0,
      fallback: 0,
      limited: 0,
      error: 0,
      inputTokens: 0,
      outputTokens: 0,
      nanoUSD: 0,
    };
    const next = {
      ...sum,
      [args.outcome]: sum[args.outcome] + 1,
      inputTokens: sum.inputTokens + args.inputTokens,
      outputTokens: sum.outputTokens + args.outputTokens,
      nanoUSD: sum.nanoUSD + args.nanoUSD,
    };
    if (existing) await ctx.db.replace("modelDays", existing._id, next);
    else await ctx.db.insert("modelDays", next);
  },
});

const sample = 5000;
const percentile = (sorted: number[], p: number) =>
  sorted.length ? sorted[Math.ceil(sorted.length * p) - 1] : null;

// Convex URLs are public, so the secret and password are both checked here. This is
// a mutation because it counts wrong passwords. Once a network runs out, even the
// right one is refused, or a guesser could tell when they hit it.
export const today = mutation({
  args: {
    secret: v.optional(v.string()),
    ip: v.optional(v.string()),
    password: v.string(),
    day: v.string(),
  },
  handler: async (ctx, { secret, ip, password, day }) => {
    requireServer(secret);
    const expected = process.env.ADMIN_PASSWORD ?? "";
    if (expected.length < 16) {
      console.warn(
        "Set ADMIN_PASSWORD to 16 or more characters to open /admin",
      );
      return null;
    }
    await limiter.check(ctx, "wrongPasswords", { key: ip, throws: true });
    if ((await sha256(password)) !== (await sha256(expected))) {
      await limiter.limit(ctx, "wrongPasswords", { key: ip });
      return null;
    }
    const calls = await ctx.db
      .query("modelCalls")
      .withIndex("by_creation_time", (q) =>
        q.gte("_creationTime", Date.parse(day)),
      )
      .order("desc")
      .take(sample);
    const latencies = calls
      .filter((c) => c.outcome !== "limited")
      .map((c) => c.latencyMs)
      .sort((a, b) => a - b);
    // Read each outcome separately so a burst of one can't hide the others.
    const failures = await Promise.all(
      (["error", "fallback", "limited"] as const).map((outcome) =>
        ctx.db
          .query("modelCalls")
          .withIndex("outcome", (q) => q.eq("outcome", outcome))
          .order("desc")
          .take(10),
      ),
    );
    return {
      totals: await totals(ctx, day),
      p50: percentile(latencies, 0.5),
      p95: percentile(latencies, 0.95),
      sampled: calls.length === sample,
      failures: failures
        .flat()
        .sort((a, b) => b._creationTime - a._creationTime),
    };
  },
});
