import { createHmac } from "node:crypto";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { tagged } from "../convex/calendar";
import schema from "../convex/schema";

const modules = import.meta.glob([
  "../convex/**/*.ts",
  "!../convex/convex.config.ts",
]);
const secret = "test-webhook-secret";
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 21, 10, 15));
  vi.stubEnv("INTRO_CALENDAR", "cal");
  vi.stubEnv("CAL_WEBHOOK_SECRET", secret);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

// Maya has Sam's link and hasn't booked yet.
async function linked() {
  const t = convexTest(schema, modules);
  const base = { token: "web:" + crypto.randomUUID(), employee: "Nina" };
  const maya = async () =>
    (await t.query(api.intros.view, { ...base, sales: false }))!.contacts.find(
      (c) => c.profile.id === "maya",
    )!;
  const cmd = (op: string, extra = {}) =>
    t.mutation(api.intros.command, { ...base, op, person: "maya", ...extra });
  const settle = async () => {
    await vi.advanceTimersByTimeAsync(10);
    await t.finishInProgressScheduledFunctions();
  };
  await t.action(api.provider.connect, base);
  await cmd("previewed", { text: (await maya()).opener });
  await cmd("jump");
  await settle();
  const post = (body: string, signature = sign(body)) =>
    t.fetch("/calendar/webhook", {
      method: "POST",
      headers: { "x-cal-signature-256": signature },
      body,
    });
  const link = async () => {
    await cmd("inbound", { event: "1", text: "Can we book a call?" });
    const { choices, revision } = await maya();
    await cmd("approve", { text: choices[0], revision });
    await settle();
  };
  return { maya, post, link };
}
const sign = (body: string, key = secret) =>
  createHmac("sha256", key).update(body).digest("hex");
// Fields as Cal.com's webhook docs show them, including ones we ignore.
const event = (
  ref: string | undefined,
  { uid = "b1", trigger = "BOOKING_CREATED", start = "2027-01-05T14:30:00Z" },
) =>
  JSON.stringify({
    triggerEvent: trigger,
    createdAt: "2026-12-21T10:20:00.000Z",
    payload: {
      uid,
      title: "Intro call",
      startTime: start,
      endTime: "2027-01-05T15:00:00Z",
      eventTypeId: 123,
      organizer: { name: "Sam", email: "sam@example.com" },
      attendees: [{ name: "Maya Chen", email: "maya@example.com" }],
      metadata: ref ? { ref, videoCallUrl: "https://example.com" } : {},
    },
  });

// TOPIC: Test for Cal.com bookings (webhook, signature, rescheduled, duplicate)
// WHY: The webhook URL is public, and Cal.com may deliver an event twice.
test("a signed booking marks the call once, and a reschedule moves it", async () => {
  const { maya, post, link } = await linked();
  await link();
  const { _id } = await maya();
  const created = event(_id, {});
  expect((await post(created)).status).toBe(204);
  const first = await maya();
  expect(first).toMatchObject({
    booked: true,
    callAt: Date.UTC(2027, 0, 5, 14, 30),
  });
  vi.setSystemTime(Date.now() + 60000);
  await post(created);
  expect((await maya()).bookedAt).toBe(first.bookedAt);
  await post(
    event(_id, {
      uid: "b2",
      trigger: "BOOKING_RESCHEDULED",
      start: "2027-01-06T10:00:00Z",
    }),
  );
  expect(await maya()).toMatchObject({
    booked: true,
    bookedAt: first.bookedAt,
    callAt: Date.UTC(2027, 0, 6, 10),
  });
});
test("bookings nobody signed, or for someone without the link, change nothing", async () => {
  const { maya, post, link } = await linked();
  const { _id } = await maya();
  // Correctly signed, but Maya was never sent the link.
  expect((await post(event(_id, {}))).status).toBe(204);
  expect((await maya()).booked).toBe(false);
  await link();
  const body = event(_id, {});
  for (const forged of ["", "zz", sign(body, "wrong"), sign(body + " ")])
    expect((await post(body, forged)).status).toBe(401);
  vi.stubEnv("INTRO_CALENDAR", "mock");
  expect((await post(body)).status).toBe(401);
  vi.stubEnv("INTRO_CALENDAR", "cal");
  // Sam's public page, a stranger's ID and a trigger we don't use.
  await post(event(undefined, {}));
  await post(event("not-an-id", {}));
  await post(event(_id, { trigger: "BOOKING_REQUESTED" }));
  expect((await maya()).booked).toBe(false);
});
test("only the real calendar's link carries who is booking", () => {
  const text = "yes! https://cal.com/viktor/sam";
  expect(tagged(text, "r1")).toBe(`${text}?metadata[ref]=r1`);
  vi.stubEnv("INTRO_CALENDAR", "mock");
  expect(tagged(text, "r1")).toBe(text);
});
