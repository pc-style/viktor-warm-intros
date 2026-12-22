import { z } from "zod";
import { calendar } from "./conversation";

// TOPIC: Hot-swappable calendar layer (cal.com, booking, mock calendar, INTRO_CALENDAR)
// WHY: Prospects book on Cal.com's own page, so the app needs two things from it: a link that
// says who is booking, and the webhook that says they did. The simulator sends the same event
// through the same code, so swapping it for the real Cal.com changes nothing else.
export function liveCalendar() {
  const mode = process.env.INTRO_CALENDAR ?? "mock";
  if (mode !== "mock" && mode !== "cal") throw Error("Unknown calendar");
  return mode === "cal";
}

// The parts of Cal.com's webhook body we read. It sends many more.
// https://cal.com/docs/developing/guides/automation/webhooks
export const bookingEvent = z.object({
  triggerEvent: z.string(),
  payload: z.object({
    uid: z.string().min(1),
    startTime: z.string().refine((s) => !Number.isNaN(Date.parse(s))),
    // Whatever the booking link carried as metadata[ref].
    metadata: z.object({ ref: z.string().optional() }).nullish(),
  }),
});
export type BookingEvent = z.infer<typeof bookingEvent>;

// The employee sees and approves the plain link. The tag is added as the message leaves.
export const tagged = (body: string, ref: string) =>
  liveCalendar()
    ? body.replace(calendar, `${calendar}?metadata[ref]=${ref}`)
    : body;

// TOPIC: Simulated Cal.com (mock booking, fake calendar event)
// WHY: It builds the body Cal.com would post and passes it through the same check, so a change
// that breaks real bookings breaks the demo too.
export const simulated = (ref: string, start: number) =>
  bookingEvent.parse({
    triggerEvent: "BOOKING_CREATED",
    createdAt: new Date().toISOString(),
    payload: {
      uid: `mock-${ref}`,
      title: "Intro call with Sam",
      startTime: new Date(start).toISOString(),
      endTime: new Date(start + 30 * 60000).toISOString(),
      organizer: { name: "Sam", timeZone: "Europe/London" },
      metadata: { ref },
    },
  });

// Cal.com signs the raw body with the webhook's secret. verify() compares in constant time.
export async function signedByCal(
  secret: string,
  body: string,
  signature: string,
) {
  if (!/^[0-9a-f]{64}$/i.test(signature)) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const bytes = Uint8Array.from(signature.match(/../g)!, (hex) =>
    parseInt(hex, 16),
  );
  return crypto.subtle.verify("HMAC", key, bytes, encoder.encode(body));
}
