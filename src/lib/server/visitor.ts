import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { error, json, type Cookies } from "@sveltejs/kit";
import {
  calculateRateLimit,
  DAY,
  isRateLimitError,
  MINUTE,
} from "@convex-dev/rate-limiter";
import { checkBotId } from "botid/server";
import { redacted } from "./log";

// One IPv6 customer usually controls a whole /64, so rotating inside it is still one visitor.
function network(address: string) {
  const v4 = /(\d+\.){3}\d+$/.exec(address)?.[0];
  if (v4 || isIP(address) !== 6) return v4 ?? address;
  const [head, tail = ""] = new URL(
    `http://[${address.split("%")[0]}]`,
  ).hostname
    .slice(1, -1)
    .split("::")
    .map((part) => part.split(":").filter(Boolean));
  const gap = Array(8 - head.length - tail.length).fill("0");
  return [...head, ...gap, ...tail].slice(0, 4).join(":");
}

// Convex shuts the demo off after too many calls in a day, and calls it refuses may count.
// Each server instance keeps its own totals. The firewall rule in the README covers them all.
const traffic = [
  { kind: "token bucket", rate: 240, period: MINUTE },
  { kind: "fixed window", rate: 3000, period: DAY, start: 0 },
] as const;
const used = traffic.map(
  () => new Map<string, { value: number; ts: number }>(),
);

// TOPIC: Rate limits at the web server (flood, too many requests, 429, abuse)
// WHY: Even refused calls may count toward the Convex quota, so a flood is stopped before it.
/** Refuses a network that sends too many requests, before it costs a Convex call. */
export function flood(address: string) {
  const key = network(address);
  for (const [i, config] of traffic.entries()) {
    const { value, ts, retryAfter } = calculateRateLimit(
      used[i].get(key) ?? null,
      config,
      Date.now(),
      1,
    );
    if (retryAfter) return wait(retryAfter);
    if (used[i].size > 50000) used[i].clear();
    used[i].set(key, { value, ts });
  }
}

// Renamed when workspaces got a demo clock. Older ones have none, so they start over.
export const sessionCookie = "intro-clock";
/** The visitor's session, or nothing if this server can't have set the cookie. */
export function session(cookies: Cookies) {
  const token = cookies.get(sessionCookie);
  return token && /^web:[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(token)
    ? token
    : undefined;
}

/** Proves to Convex that this server is calling. Convex sees a keyed hash, never the address. */
export function caller(address = "") {
  const secret = process.env.INTRO_SERVER_SECRET;
  const ip =
    secret && address
      ? createHmac("sha256", secret).update(network(address)).digest("hex")
      : undefined;
  return { secret, ip };
}

// TOPIC: Bot check (BotID, captcha, spam, automated traffic)
// WHY: Runs before every action in the hosted demo. If the check itself fails, the request is
// refused, or breaking the check would be the way around it.
export async function human() {
  if (import.meta.env.VITE_BOTID !== "true") return true;
  try {
    // An outage can answer without a verdict, and that isn't a person.
    return (await checkBotId()).isBot === false;
  } catch (e) {
    // A malformed challenge can also make the check throw, so an error never lets a request in.
    console.error("BotID check failed", redacted(e));
    return false;
  }
}

/** Answers a failed Convex call. A 429 is about this visitor. A 503 means nobody can use the demo. */
export function failed(e: unknown) {
  if (isRateLimitError(e)) return wait(e.data.retryAfter);
  console.error("Convex call failed", redacted(e));
  error(503, "This demo isn’t responding right now. Try again in a minute.");
}

function wait(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  const message =
    seconds <= 60
      ? `You’re moving faster than this demo allows. Try again in ${seconds} second${seconds === 1 ? "" : "s"}.`
      : "Your network has reached today’s demo limit. It resets at midnight UTC.";
  return json(
    { message },
    { status: 429, headers: { "retry-after": String(seconds) } },
  );
}
