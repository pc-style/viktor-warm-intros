import { v, ConvexError } from "convex/values";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { modelEnabled } from "./model";
import { authorize, enabled, remoteMode } from "./provider";
import { isRateLimitError } from "@convex-dev/rate-limiter";
import { costly, throttle } from "./limits";
import { intent, person } from "./schema";
import { employee } from "./team";
import { explain, priority, select, tie } from "./targeting";
import { simulated, type BookingEvent } from "./calendar";
import { openings, shared, stage, template } from "./handoff";
import { persona, replyDelay, scripted, textOf } from "./personas";
import { later, nextStep, now, skipTo, startClock } from "./clock";
import { officeTime } from "./time";
import {
  celebrate,
  control,
  needsYou,
  nudge,
  startRoutine,
  timeline,
} from "./proactive";
import {
  decision,
  calendar,
  fresh,
  handoff,
  replies,
  unshown,
  validCalendar,
} from "./conversation";

const day = 86400000,
  veto = 900000;
type Session = Doc<"sessions">;
type Referral = Doc<"referrals">;
const workspace = (ctx: QueryCtx, token: string) =>
  ctx.db
    .query("sessions")
    .withIndex("token", (q) => q.eq("token", token))
    .take(100);
const owner = (s: Session) => s.employee ?? "Nina";
const needsPreview = (token = "") =>
  token.startsWith("slack:") || token.startsWith("web:");
const rows = (ctx: QueryCtx, s: Session) =>
  ctx.db
    .query("referrals")
    .withIndex("owner", (q) => q.eq("session", s._id))
    .take(500);
const latest = (ctx: QueryCtx, r: Referral) =>
  ctx.db
    .query("attempts")
    .withIndex("turn", (q) => q.eq("ref", r._id))
    .order("desc")
    .first();
// Only openers have a day, so the latest day belongs to the last opener.
const lastOpener = async (ctx: QueryCtx, s: Session) => {
  const a = await ctx.db
    .query("attempts")
    .withIndex("slot", (q) => q.eq("account", s.account))
    .order("desc")
    .first();
  return a?.day === undefined ? null : a;
};
// TOPIC: Daily limit (one intro a day, 24 hours apart, rate of outreach, office hours)
// WHY: Counting 24 hours from the last send stops two intros going out around midnight. Replies
// are exempt, because the employee approves each one.
// When this account may send its next opener: 24 hours after the last one and, where the
// workspace has an office clock, in office hours.
async function slot(ctx: QueryCtx, s: Session, from: number) {
  const last = await lastOpener(ctx, s);
  const at = last
    ? Math.max(from, (last.at ?? last._creationTime) + day)
    : from;
  return s.clock ? officeTime(at) : at;
}
const thread = (ctx: QueryCtx, r: Referral) =>
  ctx.db
    .query("messages")
    .withIndex("chronological", (q) => q.eq("ref", r._id))
    .order("desc");
const stale = () =>
  new ConvexError("This conversation changed. Check the latest message.");

export const view = query({
  args: {
    secret: v.optional(v.string()),
    token: v.string(),
    sales: v.boolean(),
    employee,
  },
  handler: async (ctx, { secret, token, sales, employee }) => {
    token = (await authorize(ctx, secret, token, employee, sales)).token;
    const members = await workspace(ctx, token);
    const s = members.find((m) => owner(m) === employee);
    const contacts = [];
    const visible = sales ? members : s ? [s] : [];
    for (const member of visible)
      for (const r of await rows(ctx, member)) {
        if (r.profile.employee !== owner(member)) continue;
        if (!member.connected || (sales && !shared(r, member))) continue;
        const history = (await thread(ctx, r).take(100)).reverse();
        const last = history.at(-1),
          sent = history.filter((m) => !m.incoming).map((m) => m.body),
          attempt = await latest(ctx, r);
        const pending =
          !r.blocked && attempt && attempt.status !== "sent"
            ? attempt.status
            : null;
        const linkSent =
          r.linkSent ||
          history.some((m) => !m.incoming && m.body.includes(calendar));
        const choices =
          last?.incoming &&
          !r.blocked &&
          !pending &&
          !r.rejected &&
          !r.drafting &&
          !r.booked
            ? (r.suggestions ??
              fresh(
                replies(
                  last.body,
                  linkSent,
                  owner(member),
                  history.at(-2)?.incoming ? history.at(-2)?.body : "",
                  unshown(r.profile.facts?.sample, sent),
                  false,
                  last.intent,
                ),
                sent,
                owner(member),
              ))
            : [];
        const status =
          r.blocked ??
          (r.drafting
            ? r.revision
              ? "Drafting replies…"
              : "Writing intro…"
            : pending
              ? pending === "dispatching"
                ? "Sending…"
                : "Checking delivery"
              : r.won
                ? "Customer"
                : r.booked
                  ? "Booked"
                  : r.rejected
                    ? "Drafts rejected"
                    : choices.length
                      ? "Needs reply"
                      : linkSent
                        ? "Link sent"
                        : last
                          ? "Sent"
                          : member.paused
                            ? "Paused"
                            : r.due
                              ? "Scheduled"
                              : r.awaitingPreview
                                ? "Preview ready"
                                : "Queued");
        const {
          suggestions,
          workspace: _workspace,
          answerJob: _answerJob,
          bookingId: _bookingId,
          ...contact
        } = r;
        contacts.push({
          ...contact,
          opener: (r.drafting && !r.revision) || undrafted(r) ? "" : r.opener,
          history,
          choices,
          ending:
            choices.length &&
            choices.every((t) => t.endsWith(handoff(owner(member))))
              ? handoff(owner(member))
              : "",
          status,
          pending,
          outgoing: pending ? attempt!.body : "",
          why: explain(r.profile, r.blocked),
          stage: stage(r, history),
          brief: sales ? (r.brief ?? template(r, history)) : undefined,
          briefed: !!r.brief,
          lastActivity: Math.max(
            last?.at ?? last?._creationTime ?? 0,
            r.bookedAt ?? 0,
            r.wonAt ?? 0,
          ),
        });
      }
    // Everyone in the workspace reads #sales, so a post carries no thread content.
    const booked = await ctx.db
      .query("referrals")
      .withIndex("booked", (q) => q.eq("workspace", token).gt("bookedAt", 0))
      .order("desc")
      .take(50);
    return {
      bookings: booked
        .filter((r) =>
          shared(
            r,
            members.find((m) => m._id === r.session),
          ),
        )
        .reverse()
        .map(({ bookedAt, callAt, profile: p }) => ({
          at: bookedAt!,
          callAt,
          person: p.id,
          name: p.name,
          role: p.role,
          company: p.company,
          employee: p.employee,
          workedTogether: p.workedTogether,
        })),
      connected: s?.connected ?? false,
      paused: s?.paused ?? false,
      offset: s?.offset ?? 0,
      timeline: await timeline(ctx, members, s, sales),
      contacts: contacts.sort((a, b) =>
        sales
          ? // Sam has a call to prepare for these.
            Number(b.stage === "Booked") - Number(a.stage === "Booked") ||
            b.lastActivity - a.lastActivity
          : // Most of a network is ruled out, so those people go last.
            Number(!!a.blocked && !a.revision) -
              Number(!!b.blocked && !b.revision) ||
            (a.due ?? Infinity) - (b.due ?? Infinity) ||
            priority(b.profile) - priority(a.profile),
      ),
    };
  },
});

// Only the next person in line gets a draft, so the rest hold a template nobody has seen.
// Text the employee was shown stays as it is, because they may have edited it.
// awaitingPreview is unset until then, and undoing a skip only turns it off.
const undrafted = (r: Referral) =>
  modelEnabled() &&
  !r.source &&
  !r.revision &&
  !r.blocked &&
  r.awaitingPreview === undefined;

// TOPIC: Queue (who goes next, scheduling, order, priority)
// WHY: Only the best-scoring person gets an AI draft, so calls aren't spent on people who may
// be skipped or claimed by a teammate first.
// Pass redate = false to start the next draft without moving anyone's date, and
// draft = false to show the template instead of starting one.
export async function schedule(
  ctx: MutationCtx,
  s: Session,
  redate = true,
  draft = true,
) {
  if (!s.connected || s.paused) return;
  const queue = (await rows(ctx, s))
    .filter((r) => !r.blocked && !r.revision && r.profile.employee === owner(s))
    .sort((a, b) => priority(b.profile) - priority(a.profile));
  const preview = !s.remote && needsPreview(s.token);
  if (!preview && queue.some((r) => r.drafting)) return;
  let due = now(s) + veto,
    next = true;
  for (const r of queue) {
    if (await latest(ctx, r)) continue;
    // Today's intro is out. The morning digest brings the next draft.
    if (
      preview &&
      s.clock &&
      (await lastOpener(ctx, s))?.day === Math.floor(now(s) / day)
    )
      return;
    if (next && !r.drafting && undrafted(r)) {
      if (redate) await ctx.db.patch("referrals", r._id, { due: undefined });
      if (draft) return generate(ctx, r._id, 0);
      await ctx.db.patch("referrals", r._id, { source: "template" });
    }
    if (!redate) return;
    next = false;
    // The client acknowledges the actual text before the veto window starts.
    if (preview) {
      if (r.drafting) return;
      await ctx.db.patch("referrals", r._id, {
        due: undefined,
        awaitingPreview: true,
        offered: r.offered ?? now(s),
      });
      return;
    }
    due = await slot(ctx, s, due);
    await ctx.db.patch("referrals", r._id, { due });
    await later(ctx, s, due, "dispatch", { ref: r._id });
    due += day;
  }
}

async function generate(
  ctx: MutationCtx,
  ref: Id<"referrals">,
  revision: number,
) {
  // A retry keeps its revision, so an earlier run's timeout must not end it.
  const run = ((await ctx.db.get("referrals", ref))?.draftRun ?? 0) + 1;
  await ctx.db.patch("referrals", ref, {
    drafting: true,
    source: undefined,
    draftRun: run,
  });
  await ctx.scheduler.runAfter(
    0,
    revision ? internal.replies.suggest : internal.drafting.generate,
    { ref, revision, run },
  );
  // Actions are at-most-once. A lost result must not leave the queue stuck. Replies make two
  // calls of up to 20 seconds each: one reads the message, one writes.
  await ctx.scheduler.runAfter(
    revision ? 45000 : 30000,
    internal.intros.saveDrafts,
    {
      ref,
      revision,
      run,
      drafts: [],
    },
  );
}

export const saveDrafts = internalMutation({
  args: {
    ref: v.id("referrals"),
    revision: v.number(),
    run: v.optional(v.number()),
    drafts: v.array(v.string()),
    ranked: v.optional(v.boolean()),
    notice: v.optional(v.string()),
  },
  handler: async (ctx, { ref, revision, run, drafts, ranked, notice }) => {
    const r = await ctx.db.get("referrals", ref);
    if (!r?.drafting || r.revision !== revision || r.blocked) return;
    if (run !== undefined && run !== r.draftRun) return;
    if (revision) {
      // The model never read their message, so the rules do.
      const [last, prior] = await thread(ctx, r).take(2);
      if (last?.incoming && !last.intent) {
        const ruled = decision(
          last.body,
          r.linkSent,
          prior?.incoming ? prior.body : "",
        );
        await heard(ctx, r, ruled, last.at ?? last._creationTime);
        if (ruled.closed) return;
      }
    }
    await ctx.db.patch("referrals", ref, {
      drafting: false,
      ranked: !!ranked && !!drafts.length,
      source: drafts.length ? "model" : "template",
      notice,
      ...(revision
        ? { suggestions: drafts.length ? drafts : undefined }
        : { opener: drafts[0] ?? r.opener }),
    });
    if (!revision) {
      const session = (await ctx.db.get("sessions", r.session))!;
      // A later draft finishing must not restart an earlier Slack preview's veto window,
      // or move a gateway intro that still leaves one.
      if (
        needsPreview(session.token)
          ? (await rows(ctx, session)).some(
              (c) => c.due || (c.awaitingPreview && !c.blocked),
            )
          : r.due && r.due - now(session) >= veto
      )
        return;
      await schedule(ctx, session);
    }
  },
});

// Acts on what a prospect meant: closes the thread, or notes the interest and sets a reminder.
async function heard(
  ctx: MutationCtx,
  r: Referral,
  { closed, offer }: { closed: string | null; offer: boolean },
  at: number,
) {
  if (closed) return block(ctx, r, closed);
  const s = (await ctx.db.get("sessions", r.session))!;
  if (offer) await ctx.db.patch("referrals", r._id, { interested: true });
  if (offer || s.clock)
    await later(ctx, s, at + 4 * 3600000, "remind", {
      ref: r._id,
      revision: r.revision,
    });
}
// Saves how the model read the latest message. False when no reply should be drafted.
export const saveIntent = internalMutation({
  args: { ref: v.id("referrals"), revision: v.number(), intent },
  handler: async (ctx, { ref, revision, intent }) => {
    const r = await ctx.db.get("referrals", ref);
    if (!r || r.revision !== revision || r.blocked || r.booked) return false;
    const last = await thread(ctx, r).first();
    if (!last?.incoming) return false;
    if (!last.intent) {
      await ctx.db.patch("messages", last._id, { intent });
      await heard(ctx, r, intent, last.at ?? last._creationTime);
    }
    return !intent.closed;
  },
});

// TOPIC: No double sends: the claim (duplicate, idempotency, race condition, exactly one attempt)
// WHY: The attempt is saved before anything is sent. One transaction checks for an earlier
// attempt and inserts the new one, so two racing sends can't both win a turn.
// Reading the turn and slot indexes in this transaction serializes competing claims.
async function reserve(
  ctx: MutationCtx,
  s: Session,
  r: Referral,
  body: string,
) {
  const previous = await latest(ctx, r);
  if (previous && previous.turn >= r.revision) return;
  const sender = r.profile.employee,
    at = now(s);
  if (!enabled(!!s.remote) || !s.account)
    throw new ConvexError("Outreach disabled");
  if (!r.revision && (await slot(ctx, s, at)) > at) return schedule(ctx, s);
  const attempt = await ctx.db.insert("attempts", {
    ref: r._id,
    session: s._id,
    sender,
    account: s.account,
    recipient: r.profile.id,
    turn: r.revision,
    body,
    status: "dispatching",
    at,
    ...(!r.revision ? { day: Math.floor(at / day) } : {}),
  });
  await ctx.db.patch("referrals", r._id, { due: undefined });
  await ctx.scheduler.runAfter(0, internal.delivery.send, {
    attempt,
    timeout: !s.remote && s.timeout,
  });
  await ctx.scheduler.runAfter(30000, internal.delivery.reconcile, { attempt });
  if (s.timeout) await ctx.db.patch("sessions", s._id, { timeout: false });
}
async function sendDue(ctx: MutationCtx, ref: Id<"referrals">) {
  const r = await ctx.db.get("referrals", ref);
  if (!r || r.blocked || r.revision || !r.due) return;
  const s = await ctx.db.get("sessions", r.session);
  if (
    !s?.connected ||
    s.paused ||
    r.due > now(s) ||
    !s.account ||
    !enabled(!!s.remote)
  )
    return;
  // Its turn came early, for example because the person before opted out.
  if (undrafted(r)) return schedule(ctx, s);
  await reserve(ctx, s, r, r.opener);
}
export const dispatch = internalMutation({
  args: { ref: v.id("referrals") },
  handler: (ctx, { ref }) => sendDue(ctx, ref),
});

async function record(
  ctx: MutationCtx,
  r: Referral,
  event: string,
  body: string,
  incoming: boolean,
  sentAt?: number,
) {
  if (
    await ctx.db
      .query("messages")
      .withIndex("event", (q) => q.eq("ref", r._id).eq("event", event))
      .unique()
  )
    return;
  const last = await thread(ctx, r).first();
  const ruled = incoming
    ? decision(body, r.linkSent, last?.incoming ? last.body : "")
    : null;
  // The model reads the message before it drafts. Only an explicit stop closes it now.
  const reading =
    ruled?.closed !== "Opted out" &&
    incoming &&
    modelEnabled() &&
    !r.blocked &&
    !r.booked;
  const closed = reading ? null : ruled?.closed;
  const s = (await ctx.db.get("sessions", r.session))!,
    at = sentAt ?? now(s);
  await ctx.db.insert("messages", { ref: r._id, event, body, incoming, at });
  await ctx.db.patch("referrals", r._id, {
    revision: r.revision + 1,
    rejected: false,
    suggestions: undefined,
    source: undefined,
    drafting: false,
    typing: false,
    ...(!incoming && body.includes(calendar) ? { linkSent: true } : {}),
    reminder: false,
    ranked: false,
    ...(closed ? { blocked: closed, due: undefined } : {}),
  });
  if (ruled && !closed && !reading && !r.booked && !r.blocked)
    await heard(ctx, { ...r, revision: r.revision + 1 }, ruled, at);
  // Only a preview waits for its turn to get a date. Gateway intros have theirs.
  if (!incoming && !r.revision)
    await schedule(ctx, s, needsPreview(r.workspace));
  if (
    !incoming &&
    (!last || last.event.startsWith("sim:")) &&
    !r.blocked &&
    !r.booked &&
    !remoteMode()
  ) {
    const turn = { ref: r._id, revision: r.revision + 1 },
      delay = replyDelay(r.profile.id, r.revision, body);
    // Nobody answers LinkedIn in 22 seconds. On the demo clock those are minutes, so 60×
    // plays them back at the pace the Slack pilot sees.
    if (delay && s.clock) {
      const script = scripted(persona(r.profile.id)!, r.revision, body);
      if (modelEnabled() || script.move !== "ignore")
        await later(ctx, s, at + delay * 60, "respond", turn);
    } else if (delay) {
      const job = await answer(ctx, turn, delay);
      // They tap the booking link without writing. With a model, only the model
      // knows whether they answer at all.
      if (
        modelEnabled()
          ? !body.includes(calendar)
          : scripted(persona(r.profile.id)!, r.revision, body).text
      )
        await ctx.scheduler.runAfter(
          delay - 5000,
          internal.intros.startTyping,
          { ...turn, job },
        );
    }
  }
  if (incoming && !closed && !r.blocked && !r.booked && modelEnabled())
    await generate(ctx, r._id, r.revision + 1);
  if (incoming && !closed && !r.blocked) await needsYou(ctx, s);
}
export const remind = internalMutation({
  args: { ref: v.id("referrals"), revision: v.number() },
  handler: async (ctx, { ref, revision }) => {
    const r = await ctx.db.get("referrals", ref);
    if (!r || r.revision !== revision || r.booked || r.blocked || r.rejected)
      return;
    const s = await ctx.db.get("sessions", r.session);
    if (
      (r.interested || s?.clock) &&
      (await latest(ctx, r))?.status === "sent" &&
      (await thread(ctx, r).first())?.incoming
    ) {
      await ctx.db.patch("referrals", ref, { reminder: true });
      if (s?.clock && s.connected) await nudge(ctx, s, r);
    }
  },
});
// TOPIC: No double sends: the receipt (retry, timeout, uncertain delivery, idempotency key)
// WHY: A lost receipt doesn't mean a lost message. Only a gateway send is repeated, after a
// lookup finds nothing, with the same key and a cap of three retries.
export const finish = internalMutation({
  args: {
    attempt: v.id("attempts"),
    receipt: v.union(v.string(), v.null()),
    checked: v.optional(v.boolean()),
    lookupFailed: v.optional(v.boolean()),
  },
  handler: async (ctx, { attempt, receipt, checked, lookupFailed }) => {
    const a = await ctx.db.get("attempts", attempt);
    if (!a || a.status === "sent") return;
    const r = await ctx.db.get("referrals", a.ref);
    const retries = a.retries ?? 0;
    if (!receipt && (checked || lookupFailed) && retries < 3 && r) {
      const s = await ctx.db.get("sessions", a.session);
      // Only the gateway guarantees an idempotent send key. Never replay a mock send.
      if (
        s?.remote &&
        enabled(true) &&
        s.connected &&
        !r.blocked &&
        r.revision === a.turn &&
        (a.turn || (!s.paused && now(s) < (a.at ?? a._creationTime) + day))
      ) {
        await ctx.db.patch("attempts", attempt, {
          status: checked ? "dispatching" : "uncertain",
          retries: retries + 1,
          // The 24 hours until the next opener count from the last try.
          ...(checked
            ? {
                at: now(s),
                ...(a.turn ? {} : { day: Math.floor(now(s) / day) }),
              }
            : {}),
        });
        if (checked)
          await ctx.scheduler.runAfter(0, internal.delivery.send, {
            attempt,
            timeout: false,
          });
        await ctx.scheduler.runAfter(
          60000 * 2 ** retries,
          internal.delivery.reconcile,
          { attempt },
        );
        return;
      }
    }
    await ctx.db.patch("attempts", attempt, {
      status: receipt ? "sent" : "uncertain",
    });
    if (receipt && r)
      await record(ctx, r, "out:" + receipt, a.body, false, a.at);
  },
});

async function answer(
  ctx: MutationCtx,
  turn: { ref: Id<"referrals">; revision: number },
  delay: number,
  at?: number,
): Promise<Id<"_scheduled_functions">> {
  const { answerJob } = (await ctx.db.get("referrals", turn.ref))!;
  // Two jobs for one turn would both pay for the reply.
  const job = answerJob && (await ctx.db.system.get(answerJob));
  if (job && job.state.kind === "pending") await ctx.scheduler.cancel(job._id);
  const next = await ctx.scheduler.runAfter(delay, internal.replies.prospect, {
    ...turn,
    at,
  });
  await ctx.db.patch("referrals", turn.ref, { answerJob: next });
  // Actions are at-most-once. A lost reply must not leave them typing forever.
  await ctx.scheduler.runAfter(delay + 30000, internal.intros.simulate, {
    ...turn,
    job: next,
  });
  return next;
}
const turnArgs = { ref: v.id("referrals"), revision: v.number() };
export const startTyping = internalMutation({
  args: {
    ...turnArgs,
    // The reply this typing belongs to. One asked for sooner replaces both.
    job: v.id("_scheduled_functions"),
  },
  handler: async (ctx, { ref, revision, job }) => {
    const r = await ctx.db.get("referrals", ref);
    if (!r || r.revision !== revision || r.blocked || r.booked) return;
    if (r.answerJob !== job) return;
    await ctx.db.patch("referrals", ref, { typing: true });
  },
});
// Fictional prospects answer through replies.ts. A receipt, never an attempted send,
// starts their clock. A real inbound event or a disconnect supersedes them.
// Null text books the call. No text means they send nothing.
async function deliver(
  ctx: MutationCtx,
  {
    ref,
    revision,
    text,
    notice,
    at,
    job,
  }: {
    ref: Id<"referrals">;
    revision: number;
    text?: string | null;
    notice?: string;
    at?: number;
    job?: Id<"_scheduled_functions">;
  },
) {
  const r = await ctx.db.get("referrals", ref);
  if (!r || r.revision !== revision) return;
  if (job && job !== r.answerJob) return;
  // Clear this first: every early return below means no reply is coming.
  if (r.typing || notice)
    await ctx.db.patch("referrals", ref, { typing: false, notice });
  if (text === undefined || r.blocked || r.booked || remoteMode()) return;
  const s = await ctx.db.get("sessions", r.session);
  if (!s?.connected || s.remote) return;
  const last = await thread(ctx, r).first();
  if (!last || last.incoming) return;
  if (text === null) {
    if (r.linkSent) await book(ctx, s, r, at);
  } else await record(ctx, r, `sim:${revision}`, text, true, at);
}
export const simulate = internalMutation({
  args: {
    ...turnArgs,
    text: v.optional(v.union(v.string(), v.null())),
    notice: v.optional(v.string()),
    at: v.optional(v.number()),
    // Set by the timeout, which only speaks for the reply it was started with.
    job: v.optional(v.id("_scheduled_functions")),
  },
  handler: deliver,
});

// The demo clock reached the moment they answer. A model takes a few real seconds to
// write it, so the answer keeps the time it was due.
export const respond = internalMutation({
  args: turnArgs,
  handler: async (ctx, turn) => {
    const r = await ctx.db.get("referrals", turn.ref);
    if (!r || r.revision !== turn.revision || r.blocked || r.booked) return;
    const s = await ctx.db.get("sessions", r.session),
      last = await thread(ctx, r).first();
    if (!s?.connected || !last) return;
    const at = now(s);
    if (!modelEnabled()) {
      const script = scripted(
        persona(r.profile.id)!,
        turn.revision - 1,
        last.body,
      );
      return deliver(ctx, { ...turn, text: textOf(script), at });
    }
    await ctx.db.patch("referrals", r._id, { typing: true });
    await answer(ctx, turn, 0, at);
    if (!r.linkSent) await needsYou(ctx, s);
  },
});

// A booking hands the thread to Sales, so Viktor writes the rep's summary then.
// A private thread waits until the employee shares it.
async function handOff(ctx: MutationCtx, r: Referral) {
  if (r.private || r.brief) return;
  await ctx.db.patch("referrals", r._id, { briefing: true });
  await ctx.scheduler.runAfter(0, internal.sales.write, { ref: r._id });
  // Actions are at-most-once. Fall back to the template if the result is lost.
  await ctx.scheduler.runAfter(30000, internal.sales.save, { ref: r._id });
}
async function book(
  ctx: MutationCtx,
  s: Session,
  r: Referral,
  bookedAt = now(s),
) {
  if (r.booked) return;
  let callAt = bookedAt;
  // Reading each slot in this transaction stops two bookings from sharing it.
  for (const at of openings(bookedAt, await thread(ctx, r).take(20))) {
    const taken = await ctx.db
      .query("referrals")
      .withIndex("call", (q) => q.eq("workspace", r.workspace).eq("callAt", at))
      .first();
    if (taken) continue;
    callAt = at;
    break;
  }
  await receive(ctx, simulated(r._id, callAt), bookedAt);
}
// TOPIC: A call was booked (cal.com webhook, BOOKING_CREATED, rescheduled)
// WHY: Real and simulated bookings both end here. Cal.com may deliver an event twice, so a
// booking already saved is left alone.
async function receive(
  ctx: MutationCtx,
  { triggerEvent, payload }: BookingEvent,
  at?: number,
) {
  if (!["BOOKING_CREATED", "BOOKING_RESCHEDULED"].includes(triggerEvent))
    return;
  // Someone can book from Sam's public page without coming from an intro.
  const ref = ctx.db.normalizeId("referrals", payload.metadata?.ref ?? "");
  const r = ref && (await ctx.db.get("referrals", ref));
  if (!r || !r.linkSent || r.bookingId === payload.uid) return;
  const callAt = Date.parse(payload.startTime);
  if (r.booked) {
    if (triggerEvent === "BOOKING_RESCHEDULED")
      await ctx.db.patch("referrals", r._id, {
        callAt,
        bookingId: payload.uid,
      });
    return;
  }
  const s = (await ctx.db.get("sessions", r.session))!;
  const bookedAt = at ?? now(s);
  await ctx.db.patch("referrals", r._id, {
    booked: true,
    bookedAt,
    callAt,
    bookingId: payload.uid,
    reminder: false,
    drafting: false,
    typing: false,
  });
  await handOff(ctx, r);
  await celebrate(ctx, s, r, bookedAt);
}
export const calendarEvent = internalMutation({
  args: {
    triggerEvent: v.string(),
    payload: v.object({
      uid: v.string(),
      startTime: v.string(),
      metadata: v.optional(
        v.union(v.null(), v.object({ ref: v.optional(v.string()) })),
      ),
    }),
  },
  handler: (ctx, event) => receive(ctx, event),
});
export async function win(ctx: MutationCtx, token: string, r: Referral) {
  if (r.won) return;
  const s = (await ctx.db.get("sessions", r.session))!;
  await ctx.db.patch("referrals", r._id, { won: true, wonAt: now(s) });
  await excludeCompany(ctx, token, r.profile.company);
}

const companyKey = (company: string) => company.trim().toLowerCase();
const customer = (ctx: QueryCtx, token: string, company: string) =>
  ctx.db
    .query("customers")
    .withIndex("company", (q) =>
      q.eq("workspace", token).eq("company", companyKey(company)),
    )
    .unique();
async function block(ctx: MutationCtx, r: Referral, reason: string) {
  await ctx.db.patch("referrals", r._id, {
    blocked: reason,
    due: undefined,
    drafting: false,
    typing: false,
    suggestions: undefined,
  });
}
// Being drafted, shown or dated. While someone is, the line moves on by itself.
const inHand = (r: Referral) =>
  !r.blocked && !r.revision && !!(r.drafting || r.awaitingPreview || r.due);
async function excludeCompany(
  ctx: MutationCtx,
  token: string,
  company: string,
  draft = true,
) {
  if (await customer(ctx, token, company)) return;
  await ctx.db.insert("customers", {
    workspace: token,
    company: companyKey(company),
  });
  for (const member of await workspace(ctx, token)) {
    const moving = (await rows(ctx, member)).some(inHand);
    for (const existing of await rows(ctx, member)) {
      // A skip can be undone, so it must not hide that the company became a customer.
      if (
        (!existing.blocked || existing.blocked === "Skipped") &&
        !existing.won &&
        companyKey(existing.profile.company) === companyKey(company)
      )
        await block(ctx, existing, "Existing customer");
    }
    // Only when this ruled out whoever was next: it would restart anyone else's veto window.
    if (moving && !(await rows(ctx, member)).some(inHand))
      await schedule(ctx, member, true, draft);
  }
}
// TOPIC: Who gets messaged: one teammate per prospect (deduplicate, shared contacts, claim)
// WHY: Two employees can know the same person. The closer connection gets the intro, unless
// the other teammate has already started or marked the thread private.
export const importNetwork = internalMutation({
  args: {
    token: v.string(),
    ip: v.optional(v.string()),
    employee,
    account: v.string(),
    remote: v.boolean(),
    profiles: v.array(person),
    demoClock: v.optional(v.boolean()),
  },
  handler: async (
    ctx,
    { token, ip, employee, account, remote, profiles, demoClock },
  ) => {
    if (
      remote !== remoteMode() ||
      remote !== token.startsWith("gateway:") ||
      (remote && account.startsWith("mock:"))
    )
      throw stale();
    const members = await workspace(ctx, token);
    const existing = members.find((m) => owner(m) === employee);
    const bound = await ctx.db
      .query("sessions")
      .withIndex("account", (q) => q.eq("account", account))
      .unique();
    if (
      (bound && bound._id !== existing?._id) ||
      (existing?.account && existing.account !== account)
    )
      throw stale();
    if (existing?.connected && !remote) return;
    await throttle(ctx, token, ip);
    if (!existing && members.length >= 100)
      throw new ConvexError("Workspace at capacity");
    const priorIds = new Set(
      existing ? (await rows(ctx, existing)).map((r) => r.profile.id) : [],
    );
    if (new Set([...priorIds, ...profiles.map((p) => p.id)]).size > 500)
      throw new ConvexError("Import exceeds account capacity");
    const id =
      existing?._id ??
      (await ctx.db.insert("sessions", {
        token,
        employee,
        account,
        remote,
        connected: true,
        paused: false,
        offset: 0,
        timeout: false,
        ...(demoClock && token.startsWith("web:") ? startClock(members) : {}),
      }));
    if (existing && !existing.connected)
      await ctx.db.patch("sessions", id, {
        connected: true,
        paused: false,
        account,
        remote,
      });
    const session = (await ctx.db.get("sessions", id))!;
    const affected = new Set<Id<"sessions">>();
    for (const p of profiles) {
      if (p.facts?.exclude === "Existing customer")
        await excludeCompany(ctx, token, p.company);
    }
    let changed = false;
    for (const { p, blocked, reason, opener, variant } of select(profiles)) {
      if (p.employee !== employee) throw stale();
      const hold =
        p.suppression ??
        ((await customer(ctx, token, p.company))
          ? "Existing customer"
          : blocked);
      // The indexed read and insert are one transaction, including racing account imports.
      const claim = await ctx.db
        .query("referrals")
        .withIndex("prospect", (q) =>
          q.eq("workspace", token).eq("profile.id", p.id),
        )
        .unique();
      if (claim) {
        if (p.suppression || p.facts?.exclude) {
          // Coworkers share contacts. One already ruled out leaves the queue as it was.
          if (!claim.blocked) affected.add(claim.session);
          await block(ctx, claim, p.suppression ?? p.facts!.exclude!);
          continue;
        }
        if (
          hold ||
          claim.session === id ||
          claim.blocked ||
          claim.revision ||
          claim.private ||
          tie(p).points <= tie(claim.profile).points ||
          (await latest(ctx, claim))
        )
          continue;
        affected.add(claim.session);
        await ctx.db.delete("referrals", claim._id);
      }
      changed = true;
      await ctx.db.insert("referrals", {
        variant,
        workspace: token,
        session: id,
        profile: p,
        blocked: hold,
        reason: hold ?? reason,
        opener,
        private: false,
        revision: 0,
        rejected: false,
        booked: false,
      });
    }
    for (const m of members)
      if (affected.has(m._id) && m._id !== id) await schedule(ctx, m);
    if (changed || !existing?.connected) await schedule(ctx, session);
    await startRoutine(ctx, session);
  },
});
export const incoming = internalMutation({
  args: {
    account: v.string(),
    recipient: v.string(),
    messageId: v.string(),
    body: v.string(),
  },
  handler: async (ctx, { account, recipient, messageId, body }) => {
    const s = await ctx.db
      .query("sessions")
      .withIndex("account", (q) => q.eq("account", account))
      .unique();
    if (!s?.remote || !remoteMode()) return false;
    const closed = decision(body).closed;
    // A softer no in a live thread goes to the model with the rest of the conversation.
    const live =
      closed !== "Opted out" && modelEnabled() && s.connected
        ? await ctx.db
            .query("referrals")
            .withIndex("owner", (q) =>
              q.eq("session", s._id).eq("profile.id", recipient),
            )
            .unique()
        : null;
    const readable =
      live?.revision &&
      !live.blocked &&
      !live.booked &&
      (await latest(ctx, live))?.status === "sent";
    if (closed && !readable) {
      const claim = await ctx.db
        .query("referrals")
        .withIndex("prospect", (q) =>
          q.eq("workspace", s.token).eq("profile.id", recipient),
        )
        .unique();
      if (claim && claim.blocked !== "Opted out") {
        if (
          claim.session === s._id &&
          s.connected &&
          (await latest(ctx, claim))
        )
          await record(ctx, claim, "in:" + messageId, body, true);
        else await block(ctx, claim, closed);
      }
      return true;
    }
    if (!s.connected) return false;
    const r = await ctx.db
      .query("referrals")
      .withIndex("owner", (q) =>
        q.eq("session", s._id).eq("profile.id", recipient),
      )
      .unique();
    if (!r || r.blocked) return true;
    if (!r.revision || (await latest(ctx, r))?.status !== "sent") return false;
    await record(ctx, r, "in:" + messageId, body, true);
    return true;
  },
});
export const command = mutation({
  args: {
    secret: v.optional(v.string()),
    ip: v.optional(v.string()),
    token: v.string(),
    employee,
    op: v.string(),
    person: v.optional(v.string()),
    text: v.optional(v.string()),
    revision: v.optional(v.number()),
    original: v.optional(v.string()),
    event: v.optional(v.string()),
  },
  handler: async (
    ctx,
    {
      secret,
      ip,
      token,
      op,
      employee,
      person,
      text,
      revision,
      event,
      original,
    },
  ) => {
    token = (await authorize(ctx, secret, token, employee)).token;
    // A limit must never stop someone from cancelling an intro. It only costs them the
    // next person's draft.
    let draft = true;
    if (costly.includes(op))
      try {
        await throttle(ctx, token, ip);
      } catch (e) {
        if (!isRateLimitError(e) || (op !== "skip" && op !== "customer"))
          throw e;
        draft = false;
      }
    if (
      remoteMode() &&
      [
        "reset",
        "jump",
        "advance",
        "timeout",
        "inbound",
        "book",
        "convert",
        "remind",
        "speed",
        "until",
      ].includes(op)
    )
      throw stale();
    const members = await workspace(ctx, token);
    if (op === "reset") {
      for (const m of members)
        await ctx.db.patch("sessions", m._id, {
          connected: false,
          paused: true,
        });
      return;
    }
    const s = members.find((m) => owner(m) === employee);
    if (!s?.connected) throw stale();
    if (op === "disconnect") {
      await ctx.db.patch("sessions", s._id, { connected: false, paused: true });
      return;
    }
    if (op === "pause" || op === "resume") {
      if (s.paused === (op === "pause")) return;
      await ctx.db.patch("sessions", s._id, { paused: op === "pause" });
      if (op === "resume") await schedule(ctx, { ...s, paused: false });
      return;
    }
    if (op === "speed" || op === "until")
      return control(ctx, s, op, Number(text));
    const r = (await rows(ctx, s)).find(
      (x) => x.profile.id === person && x.profile.employee === employee,
    );
    if (!r) throw stale();
    if (op === "private" || op === "share") {
      if (op === "private" && r.booked && !r.private)
        throw new ConvexError("Sam needs this thread for the call");
      if (r.private === (op === "private")) return;
      await ctx.db.patch("referrals", r._id, { private: op === "private" });
      if (op === "share" && r.booked)
        await handOff(ctx, { ...r, private: false });
      return;
    }
    const a = await latest(ctx, r);
    if (op === "check" && a?.status === "uncertain") {
      await ctx.scheduler.runAfter(0, internal.delivery.reconcile, {
        attempt: a._id,
        manual: true,
      });
      return;
    }
    if (op === "unskip" && r.blocked === "Skipped") {
      await ctx.db.patch("referrals", r._id, { blocked: null });
      // Whoever moved up waits again, or both would hold a send window.
      for (const c of await rows(ctx, s))
        if (c.due || c.awaitingPreview)
          await ctx.db.patch("referrals", c._id, {
            due: undefined,
            awaitingPreview: false,
          });
      // Drafts them again if the skip threw their unfinished draft away.
      return schedule(ctx, s);
    }
    if (r.blocked) throw stale();
    if (op === "convert" && r.booked) return win(ctx, token, r);
    if (op === "remind" && r.interested && r.revision === revision) {
      await ctx.scheduler.runAfter(0, internal.intros.remind, {
        ref: r._id,
        revision,
      });
      return;
    }
    if (op === "stop" && a?.status === "uncertain" && revision === r.revision) {
      await block(ctx, r, "Outreach stopped");
      return;
    }
    if (a && a.status !== "sent") throw stale();
    if (!r.revision) {
      if (!s.remote && !s.paused && !r.drafting && !a) {
        // TOPIC: 15-minute veto (undo window, preview, review before sending, approval)
        // WHY: The clock starts when the app confirms it showed this exact text, so nothing sends
        // unseen. Saving an edit asks for a new preview and a new 15 minutes.
        if (op === "previewed" && r.awaitingPreview && text === r.opener) {
          let due = now(s) + veto;
          for (const other of await rows(ctx, s))
            if (other.due) due = Math.max(due, other.due + day);
          due = await slot(ctx, s, due);
          await ctx.db.patch("referrals", r._id, {
            due,
            awaitingPreview: false,
          });
          await later(ctx, s, due, "dispatch", { ref: r._id });
          return;
        }
        if (
          op === "edit" &&
          r.due &&
          revision === 0 &&
          original === r.opener &&
          text?.trim() &&
          text.length <= 1000 &&
          validCalendar(text, false)
        ) {
          await ctx.db.patch("referrals", r._id, {
            opener: text.trim(),
            due: undefined,
            awaitingPreview: true,
            // Their wording now, so neither a retry nor an undone skip replaces it.
            source: "employee",
          });
          return;
        }
        if (op === "redraft" && r.source === "template") {
          // Back to nothing shown, so undoing a skip starts the draft again.
          await ctx.db.patch("referrals", r._id, {
            due: undefined,
            awaitingPreview: undefined,
          });
          return generate(ctx, r._id, 0);
        }
      }
      // TOPIC: Skip a person (veto, do not contact, existing customer)
      // WHY: A skip drops one person. Marking a customer rules out everyone at that company, for the
      // whole team.
      if (op === "skip" || op === "customer") {
        if (op === "customer")
          await excludeCompany(ctx, token, r.profile.company, draft);
        else await block(ctx, r, "Skipped");
        return schedule(ctx, s, true, draft);
      }
      if ((op === "jump" || op === "timeout") && !s.paused && r.due) {
        const next = (await rows(ctx, s))
          .filter((x) => x.due)
          .sort((x, y) => x.due! - y.due!)[0];
        if (next?._id !== r._id) throw stale();
        if (s.clock) {
          await ctx.db.patch("sessions", s._id, { timeout: op === "timeout" });
          return skipTo(ctx, s, r.due);
        }
        await ctx.db.patch("sessions", s._id, {
          offset: Math.max(s.offset, r.due - Date.now()),
          timeout: op === "timeout",
        });
        return sendDue(ctx, r._id);
      }
      throw stale();
    }
    if (
      op === "advance" &&
      !s.remote &&
      r.revision === revision &&
      revision === 1 &&
      !r.booked
    ) {
      // A second click would pay for the same reply twice.
      if (r.typing) return;
      const at = await nextStep(ctx, r);
      if (at) return skipTo(ctx, s, at);
      await ctx.db.patch("referrals", r._id, { typing: true });
      // A model takes its own time. The script needs a moment to look typed.
      return answer(ctx, { ref: r._id, revision }, modelEnabled() ? 0 : 1500);
    }
    if (
      op === "inbound" &&
      text?.trim() &&
      text.length <= 1000 &&
      event &&
      r.revision < 90
    )
      return record(ctx, r, "in:" + event, text.trim(), true);
    const messages = await thread(ctx, r).take(100);
    const linkSent =
      r.linkSent ||
      messages.some((m) => !m.incoming && m.body.includes(calendar));
    if (op === "book" && linkSent) {
      const at =
        messages[0]?.body.includes(calendar) && (await nextStep(ctx, r));
      if (at) await skipTo(ctx, s, at);
      // With a model, their answer is still on its way. This command doesn't wait for it.
      return book(
        ctx,
        (await ctx.db.get("sessions", s._id))!,
        (await ctx.db.get("referrals", r._id))!,
      );
    }
    const last = messages[0];
    if (r.drafting || r.booked || r.revision !== revision || !last?.incoming)
      throw stale();
    if (op === "redraft" && r.source === "template" && !r.rejected)
      return generate(ctx, r._id, r.revision);
    if (op === "reject" || op === "restore") {
      await ctx.db.patch("referrals", r._id, {
        rejected: op === "reject",
        reminder: false,
      });
      return;
    }
    if (
      // TOPIC: Approve a reply (human in the loop, suggested replies, calendar link)
      // WHY: Viktor never answers a prospect by himself. The server also checks that the reply is for
      // the latest message and that its calendar link was asked for.
      op === "approve" &&
      !r.rejected &&
      text?.trim() &&
      text.length <= 1000
    ) {
      if (
        !validCalendar(
          text,
          decision(
            last.body,
            linkSent,
            messages[1]?.incoming ? messages[1].body : "",
            last.intent,
          ).offer,
        )
      )
        throw new ConvexError("Calendar link not requested");
      return reserve(ctx, s, r, text.trim());
    }
    throw stale();
  },
});
