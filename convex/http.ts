import { httpRouter } from "convex/server";
import { z } from "zod";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { bookingEvent, liveCalendar, signedByCal } from "./calendar";
import { remoteMode } from "./provider";

const http = httpRouter();
const field = z.string().trim().min(1).max(1000);
const event = z.object({
  account: field,
  recipient: field,
  messageId: field,
  body: field,
});
// TOPIC: Incoming LinkedIn messages (webhook, inbound, replies from real LinkedIn)
// WHY: The gateway posts replies here with its own key. A 503 asks it to retry, and message IDs
// make a repeated delivery harmless.
http.route({
  path: "/network/incoming",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const secret = process.env.INTRO_WEBHOOK_KEY;
    if (
      !remoteMode() ||
      !secret ||
      req.headers.get("authorization") !== `Bearer ${secret}`
    )
      return new Response(null, { status: 401 });
    const parsed = event.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return new Response(null, { status: 400 });
    const accepted = await ctx.runMutation(
      internal.intros.incoming,
      parsed.data,
    );
    return new Response(null, { status: accepted ? 204 : 503 });
  }),
});
// TOPIC: Booked calls from Cal.com (webhook, signature, x-cal-signature-256)
// WHY: The URL is public, so only a body signed with our webhook secret counts.
http.route({
  path: "/calendar/webhook",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const secret = process.env.CAL_WEBHOOK_SECRET;
    const body = await req.text();
    if (
      !liveCalendar() ||
      !secret ||
      !(await signedByCal(
        secret,
        body,
        req.headers.get("x-cal-signature-256") ?? "",
      ))
    )
      return new Response(null, { status: 401 });
    let event;
    try {
      event = bookingEvent.safeParse(JSON.parse(body)).data;
    } catch {
      return new Response(null, { status: 400 });
    }
    // Cal.com also sends events without a booking, such as its test ping.
    if (event) await ctx.runMutation(internal.intros.calendarEvent, event);
    return new Response(null, { status: 204 });
  }),
});
export default http;
