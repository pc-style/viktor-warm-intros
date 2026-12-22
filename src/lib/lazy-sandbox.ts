import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";

// The in-memory Convex runtime is nearly half of the public demo's JavaScript. A fresh tab has
// no workspace, so answer reads with the empty view until the first command needs the runtime.
const runtime = () => import("./sandbox");
const warm = () => runtime().catch(() => {});
let started = false;
export async function request(path: string, init?: RequestInit) {
  if (init) started = true;
  if (started) return (await runtime()).request(path, init);
  // Load it while the page is idle, so the first command doesn't wait.
  if ("requestIdleCallback" in window) requestIdleCallback(warm);
  else setTimeout(warm, 1000);
  const sales = new URL(path, location.href).searchParams.has("sales");
  const empty: FunctionReturnType<typeof api.intros.view> = sales
    ? { connected: false, paused: false, offset: 0, contacts: [] }
    : null;
  return Response.json(empty);
}
