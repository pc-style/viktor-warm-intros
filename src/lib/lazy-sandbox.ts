import type { View } from "./live";

// The in-memory Convex runtime is nearly half of the offline demo's JavaScript. A fresh tab has
// no workspace, so answer reads with the empty view until the first command needs the runtime.
const runtime = () => import("./sandbox");
const warm = () => runtime().catch(() => {});
const empty: View = {
  bookings: [],
  connected: false,
  paused: false,
  offset: 0,
  timeline: null,
  contacts: [],
};
let started = false;
export async function request(path: string, init?: RequestInit) {
  if (init) started = true;
  if (started) return (await runtime()).request(path, init);
  // Load it while the page is idle, so the first command doesn't wait.
  if ("requestIdleCallback" in window) requestIdleCallback(warm);
  else setTimeout(warm, 1000);
  return Response.json(empty);
}
