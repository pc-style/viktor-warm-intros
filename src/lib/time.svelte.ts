import {
  clockTime,
  day,
  demoTime,
  storyStart,
  weekday,
  type Clock,
} from "../../convex/time";

let clock = $state.raw<{ clock: Clock; due?: number } | null>(null),
  real = $state(Date.now());

// The one demo time every component reads. It holds at the next scheduled event until the
// server confirms it, so a 60× clock never runs past an event and then jumps back.
export const demo = {
  get now() {
    if (!clock) return storyStart;
    return Math.min(demoTime(clock.clock, real), clock.due ?? Infinity);
  },
  sync(next: typeof clock) {
    clock = next;
    real = Date.now();
  },
  tick() {
    real = Date.now();
  },
};

const daysAgo = (at: number) =>
  Math.floor(demo.now / day) - Math.floor(at / day);
const date = (at: number, options: Intl.DateTimeFormatOptions) =>
  new Date(at).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
export const dayLabel = (at: number) =>
  ["Today", "Yesterday"][daysAgo(at)] ??
  date(at, { weekday: "long", month: "long", day: "numeric" });
export const stamp = (at: number) =>
  daysAgo(at) > 6
    ? date(at, { month: "short", day: "numeric" })
    : (daysAgo(at) ? weekday(at, "short") + " " : "") + clockTime(at);
export function countdown(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
