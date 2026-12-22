// Shared by Convex and the browser. The demo tells one story in one fictional office,
// so its calendar is fixed and its local time is UTC, like the one-intro-per-UTC-day rule.
const hour = 3600000;
export const day = 24 * hour;
// A Thursday, two minutes after the last reply under Sam's #general post.
export const storyStart = Date.UTC(2027, 0, 14, 10, 20);
// Abandoned tabs stop posting after four weeks of demo time.
export const storyEnd = storyStart + 28 * day;

export type Clock = { offset: number; speed?: number; anchor?: number };
export const demoTime = (
  { offset, speed = 1, anchor = 0 }: Clock,
  real: number,
) => real + offset + (speed - 1) * (real - anchor);

// The next time the office clock reads this hour on one of these weekdays (0 is Sunday).
export function nextAt(after: number, hours: number, weekdays: number[]) {
  let at = Math.floor(after / day) * day + hours * hour;
  while (at <= after || !weekdays.includes(new Date(at).getUTCDay())) at += day;
  return at;
}

// Openers go out between 9 AM and 5 PM on weekdays. Outside that they wait for the next 9 AM.
export const weekdays = [1, 2, 3, 4, 5];
export function officeTime(at: number) {
  const date = new Date(at),
    hours = date.getUTCHours();
  return weekdays.includes(date.getUTCDay()) && hours >= 9 && hours < 17
    ? at
    : nextAt(at, 9, weekdays);
}

export const clockTime = (at: number) =>
  new Date(at).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });
export const weekday = (at: number, style: "short" | "long" = "long") =>
  new Date(at).toLocaleDateString("en-US", { weekday: style, timeZone: "UTC" });
