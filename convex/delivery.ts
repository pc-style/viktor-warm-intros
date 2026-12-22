import { v } from "convex/values";
import { internalAction, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { tagged } from "./calendar";
import { network, enabled, remoteMode } from "./provider";
const args = { attempt: v.id("attempts") };
// TOPIC: Last check before sending (pause, disconnect, kill switch, opt-out)
// WHY: Things can change between the claim and the send, so everything that could stop it is
// read again here.
export const read = internalQuery({
  args,
  handler: async (ctx, { attempt }) => {
    const a = await ctx.db.get("attempts", attempt);
    if (!a?.account || !a.recipient || a.status === "sent") return null;
    const s = await ctx.db.get("sessions", a.session);
    const r = await ctx.db.get("referrals", a.ref);
    if (!s || !r || !!s.remote !== remoteMode() || a.account !== s.account)
      return null;
    return {
      message: { account: a.account, recipient: a.recipient, key: attempt },
      reservedDay: s.remote ? a.day : undefined,
      ref: a.ref,
      body: a.body,
      allowed:
        a.status === "dispatching" &&
        enabled(!!s.remote) &&
        s.connected &&
        !r.blocked &&
        r.revision === a.turn &&
        (a.turn > 0 || !s.paused),
    };
  },
});
export const send = internalAction({
  args: { ...args, timeout: v.boolean() },
  handler: async (ctx, { attempt, timeout }): Promise<void> => {
    const a = await ctx.runQuery(internal.delivery.read, { attempt });
    if (!a?.allowed) return;
    if (
      a.reservedDay !== undefined &&
      a.reservedDay !== Math.floor(Date.now() / 86400000)
    ) {
      await ctx.runMutation(internal.intros.finish, { attempt, receipt: null });
      return;
    }
    const receipt = await network()
      .send(ctx, { ...a.message, body: tagged(a.body, a.ref) })
      .catch(() => null);
    await ctx.runMutation(internal.intros.finish, {
      attempt,
      receipt: timeout && !remoteMode() ? null : receipt,
    });
  },
});
// TOPIC: No double sends: reconcile (lost receipt, timeout, retry, uncertain delivery)
// WHY: After a timeout we ask LinkedIn whether the message arrived before doing anything else.
// Sending again blindly is how people get the same message twice.
export const reconcile = internalAction({
  args: { ...args, manual: v.optional(v.boolean()) },
  handler: async (ctx, { attempt, manual }): Promise<void> => {
    const a = await ctx.runQuery(internal.delivery.read, { attempt });
    if (!a) return;
    const receipt = await network()
      .lookup(ctx, a.message)
      .catch(() => undefined);
    if (manual && !receipt) return;
    await ctx.runMutation(internal.intros.finish, {
      attempt,
      receipt: receipt ?? null,
      checked: receipt !== undefined,
      lookupFailed: receipt === undefined,
    });
  },
});
