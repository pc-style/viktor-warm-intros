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
import { authorize, enabled, remoteMode } from "./provider";
import { person } from "./schema";
import { employee } from "./team";
import { priority, select } from "./targeting";
import { later, now, scripted, skipTo, startClock } from "./clock";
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
  handoff,
  replies,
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
// When this account may send its next opener: 24 hours after the last one and, where the
// workspace has an office clock, in office hours.
async function slot(ctx: QueryCtx, s: Session, from: number) {
  const last = await lastOpener(ctx, s);
  const at = last ? Math.max(from, (last.at ?? last._creationTime) + day) : from;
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
  args: { token: v.string(), sales: v.boolean(), employee },
  handler: async (ctx, { token, sales, employee }) => {
    token = (await authorize(ctx, token, employee, sales)).token;
    const members = await workspace(ctx, token);
    const s = members.find((m) => owner(m) === employee);
    if (!s && !sales) return null;
    const contacts = [];
    const visible = sales ? members : [s!];
    for (const member of visible)
      for (const r of await rows(ctx, member)) {
        if (r.profile.employee !== owner(member)) continue;
        if (!member.connected || (sales && (r.private || !r.revision)))
          continue;
        const history = (await thread(ctx, r).take(100)).reverse();
        const last = history.at(-1),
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
              replies(
                last.body,
                linkSent,
                owner(member),
                history.at(-2)?.incoming ? history.at(-2)?.body : "",
                r.profile.facts?.sample,
              ))
            : [];
        const status =
          r.blocked ??
          (r.drafting
            ? r.revision
              ? "Drafting replies…"
              : "Writing intro…"
            : pending
              ? "Checking delivery"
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
        const { suggestions, workspace: _workspace, ...contact } = r;
        contacts.push({
          ...contact,
          opener: r.drafting && !r.revision ? "" : r.opener,
          history,
          choices,
          ending:
            choices.length &&
            choices.every((t) => t.endsWith(handoff(owner(member))))
              ? handoff(owner(member))
              : "",
          status,
          pending,
        });
      }
    return {
      connected: s?.connected ?? false,
      paused: s?.paused ?? false,
      offset: s?.offset ?? 0,
      timeline: await timeline(ctx, members, s, sales),
      contacts: contacts.sort(
        (a, b) =>
          (a.due ?? Infinity) - (b.due ?? Infinity) ||
          priority(b.profile) - priority(a.profile),
      ),
    };
  },
});

async function schedule(ctx: MutationCtx, s: Session) {
  if (!s.connected || s.paused) return;
  const queue = (await rows(ctx, s))
    .filter((r) => !r.blocked && !r.revision && r.profile.employee === owner(s))
    .sort((a, b) => priority(b.profile) - priority(a.profile));
  const preview = !s.remote && needsPreview(s.token);
  if (!preview && queue.some((r) => r.drafting)) return;
  let due = now(s) + veto;
  for (const r of queue) {
    if (await latest(ctx, r)) continue;
    // The client acknowledges the actual text before the veto window starts.
    if (preview) {
      if (r.drafting) return;
      // Today's intro is out. The morning digest brings the next draft.
      if (
        s.clock &&
        (await lastOpener(ctx, s))?.day === Math.floor(now(s) / day)
      )
        return;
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
  await ctx.db.patch("referrals", ref, { drafting: true, source: undefined });
  await ctx.scheduler.runAfter(0, internal.drafting.generate, {
    ref,
    revision,
  });
  // Actions are at-most-once. A lost result must not leave the queue stuck.
  await ctx.scheduler.runAfter(30000, internal.intros.saveDrafts, {
    ref,
    revision,
    drafts: [],
  });
}

export const saveDrafts = internalMutation({
  args: {
    ref: v.id("referrals"),
    revision: v.number(),
    drafts: v.array(v.string()),
    ranked: v.optional(v.boolean()),
  },
  handler: async (ctx, { ref, revision, drafts, ranked }) => {
    const r = await ctx.db.get("referrals", ref);
    if (!r?.drafting || r.revision !== revision || r.blocked) return;
    await ctx.db.patch("referrals", ref, {
      drafting: false,
      ranked: !!ranked && !!drafts.length,
      source: drafts.length ? "model" : "template",
      ...(revision
        ? { suggestions: drafts.length ? drafts : undefined }
        : { opener: drafts[0] ?? r.opener }),
    });
    if (!revision) {
      const session = (await ctx.db.get("sessions", r.session))!;
      // A later draft finishing must not restart an earlier Slack preview's veto window.
      if (
        needsPreview(session.token) &&
        (await rows(ctx, session)).some(
          (c) => c.due || (c.awaitingPreview && !c.blocked),
        )
      )
        return;
      await schedule(ctx, session);
    }
  },
});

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
export const dispatch = internalMutation({
  args: { ref: v.id("referrals") },
  handler: async (ctx, { ref }) => {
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
    await reserve(ctx, s, r, r.opener);
  },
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
  const intent = incoming
    ? decision(body, r.linkSent, last?.incoming ? last.body : "")
    : null;
  const closed = intent?.closed;
  const s = (await ctx.db.get("sessions", r.session))!,
    at = sentAt ?? now(s);
  await ctx.db.insert("messages", { ref: r._id, event, body, incoming, at });
  await ctx.db.patch("referrals", r._id, {
    revision: r.revision + 1,
    rejected: false,
    suggestions: undefined,
    source: undefined,
    drafting: false,
    ...(!incoming && body.includes(calendar) ? { linkSent: true } : {}),
    reminder: false,
    ranked: false,
    ...(intent?.offer ? { interested: true } : {}),
    ...(closed ? { blocked: closed, due: undefined } : {}),
  });
  if (intent && !closed && (intent.offer || s.clock) && !r.booked && !r.blocked)
    await later(ctx, s, at + 4 * 3600000, "remind", {
      ref: r._id,
      revision: r.revision + 1,
    });
  if (!incoming && !r.revision && needsPreview(r.workspace))
    await schedule(ctx, s);
  if (
    !incoming &&
    (!last || last.event.startsWith("sim:")) &&
    !r.blocked &&
    !r.booked &&
    !remoteMode()
  ) {
    const step = prospectStep(r.profile.id, r.revision, body);
    // Nobody answers LinkedIn in 22 seconds. On the demo clock those are minutes, so 60×
    // plays them back at the pace the Slack pilot sees.
    if (step)
      await later(ctx, s, at + step.delay * (s.clock ? 60 : 1), "simulate", {
        ref: r._id,
        revision: r.revision + 1,
      });
  }
  if (
    incoming &&
    !closed &&
    !r.blocked &&
    !r.booked &&
    (process.env.INTRO_MODEL_URL || process.env.INTRO_OPENAI_KEY)
  )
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
        (a.turn ||
          (!s.paused && now(s) < (a.at ?? a._creationTime) + day))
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

// Fictional prospects have different priorities. A receipt, never an attempted send,
// starts their clock. A real inbound event or a disconnect supersedes the script.
function prospectStep(id: string, turn: number, body: string) {
  if (
    /\b(?:goodbye|leave it there|won’t bother|won't bother|never mind)\b/i.test(
      body,
    )
  )
    return;
  if (turn === 0) {
    switch (id) {
      case "maya":
        return {
          delay: 22000,
          text: "haha yep, still Fridays. we’re down to one page now though. can it use our own template? happy to take a look",
        };
      case "rosa":
        return {
          delay: 47000,
          text: "Interesting. Our interview notes are confidential. Could we try a made-up example here first?",
        };
      case "jo":
        return {
          delay: 86000,
          text: "Thanks for thinking of me! We just hired someone for this, so I’ll pass.",
        };
      // Ben reads the message but doesn't reply.
      default:
        return;
    }
  }
  if (id === "maya" || id === "rosa") {
    if (body.includes(calendar)) return { delay: 38000, text: null };
    if (
      turn === 2 &&
      /\b(template|blank|section|test|example|made-up|dummy|fictional)\b/i.test(
        body,
      )
    )
      return {
        delay: 27000,
        text:
          id === "maya"
            ? "the last bit, where we explain what changed. can we book a demo for next week?"
            : "A fictional study works for me. Can we schedule a call with Sam?",
      };
  }
}
export const simulate = internalMutation({
  args: { ref: v.id("referrals"), revision: v.number() },
  handler: async (ctx, { ref, revision }) => {
    const r = await ctx.db.get("referrals", ref);
    if (!r || r.revision !== revision || r.blocked || r.booked || remoteMode())
      return;
    const s = await ctx.db.get("sessions", r.session);
    if (!s?.connected || s.remote) return;
    const last = await thread(ctx, r).first();
    if (!last || last.incoming) return;
    const step = prospectStep(r.profile.id, revision - 1, last.body);
    if (!step) return;
    if (step.text === null) {
      if (r.linkSent) await book(ctx, s, r);
    } else await record(ctx, r, `sim:${revision}`, step.text, true);
  },
});

async function book(ctx: MutationCtx, s: Session, r: Referral) {
  if (r.booked) return;
  await celebrate(ctx, s, r);
  await ctx.db.patch("referrals", r._id, {
    booked: true,
    bookedAt: now(s),
    reminder: false,
    drafting: false,
  });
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
    suggestions: undefined,
  });
}
async function excludeCompany(
  ctx: MutationCtx,
  token: string,
  company: string,
) {
  if (await customer(ctx, token, company)) return;
  await ctx.db.insert("customers", {
    workspace: token,
    company: companyKey(company),
  });
  for (const member of await workspace(ctx, token)) {
    for (const existing of await rows(ctx, member)) {
      if (
        !existing.blocked &&
        !existing.won &&
        companyKey(existing.profile.company) === companyKey(company)
      )
        await block(ctx, existing, "Existing customer");
    }
  }
}
export const importNetwork = internalMutation({
  args: {
    token: v.string(),
    employee,
    account: v.string(),
    remote: v.boolean(),
    profiles: v.array(person),
    demoClock: v.optional(v.boolean()),
  },
  handler: async (
    ctx,
    { token, employee, account, remote, profiles, demoClock },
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
          await block(ctx, claim, p.suppression ?? p.facts!.exclude!);
          affected.add(claim.session);
          continue;
        }
        if (
          hold ||
          claim.session === id ||
          claim.blocked ||
          claim.revision ||
          claim.private ||
          priority(p) <= priority(claim.profile) ||
          (await latest(ctx, claim))
        )
          continue;
        affected.add(claim.session);
        await ctx.db.delete("referrals", claim._id);
      }
      changed = true;
      const ref = await ctx.db.insert("referrals", {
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
      if (
        !hold &&
        (process.env.INTRO_MODEL_URL || process.env.INTRO_OPENAI_KEY)
      )
        await generate(ctx, ref, 0);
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
    if (closed) {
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
    { token, op, employee, person, text, revision, event, original },
  ) => {
    token = (await authorize(ctx, token, employee)).token;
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
      await ctx.db.patch("referrals", r._id, { private: op === "private" });
      return;
    }
    const a = await latest(ctx, r);
    if (op === "check" && a) {
      await ctx.scheduler.runAfter(0, internal.delivery.reconcile, {
        attempt: a._id,
        manual: true,
      });
      return;
    }
    if (r.blocked) throw stale();
    if (op === "convert" && r.booked) {
      if (r.won) return;
      await ctx.db.patch("referrals", r._id, { won: true, wonAt: now(s) });
      return excludeCompany(ctx, token, r.profile.company);
    }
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
          });
          return;
        }
      }
      if (op === "skip" || op === "customer") {
        if (op === "customer")
          await excludeCompany(ctx, token, r.profile.company);
        else await block(ctx, r, "Skipped");
        return schedule(ctx, s);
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
        await ctx.scheduler.runAfter(0, internal.intros.dispatch, {
          ref: r._id,
        });
        return;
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
      const at = await scripted(ctx, r);
      if (at) return skipTo(ctx, s, at);
      await ctx.scheduler.runAfter(0, internal.intros.simulate, {
        ref: r._id,
        revision,
      });
      return;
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
        messages[0]?.body.includes(calendar) && (await scripted(ctx, r));
      return at ? skipTo(ctx, s, at) : book(ctx, s, r);
    }
    const last = messages[0];
    if (r.drafting || r.booked || r.revision !== revision || !last?.incoming)
      throw stale();
    if (op === "reject" || op === "restore") {
      await ctx.db.patch("referrals", r._id, {
        rejected: op === "reject",
        reminder: false,
      });
      return;
    }
    if (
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
          ).offer,
        )
      )
        throw new ConvexError("Calendar link not requested");
      return reserve(ctx, s, r, text.trim());
    }
    throw stale();
  },
});
