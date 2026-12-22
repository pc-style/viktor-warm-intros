import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";

export type View = FunctionReturnType<typeof api.intros.view> | null;
// The server renews a stream every 25 seconds. Longer silence means it died.
const silence = 35000;

// Calls `update` with the whole view on every change until the returned function runs.
export function live(
  path: string,
  update: (view: View) => void,
  link: (up: boolean) => void,
) {
  let source: EventSource,
    next: ReturnType<typeof setTimeout>,
    outage: ReturnType<typeof setTimeout> | undefined,
    failures = 0;
  // Most drops heal in a moment, so only report the ones that don't.
  const report = (up: boolean) => {
    if (up) {
      clearTimeout(outage);
      outage = undefined;
      link(true);
    } else outage ??= setTimeout(() => link(false), 4000);
  };
  function connect() {
    source?.close();
    clearTimeout(next);
    source = new EventSource(path);
    next = setTimeout(retry, silence);
    // Convex can hang without failing, so it counts as down until a view arrives.
    let ready = false;
    report(false);
    source.addEventListener("view", (e) => {
      ready = true;
      failures = 0;
      report(true);
      update(JSON.parse(e.data));
    });
    source.addEventListener("link", (e) => report(ready && JSON.parse(e.data)));
    source.addEventListener("renew", connect);
    source.onerror = retry;
  }
  // Every attempt costs a Convex call, so back off instead of using the browser's fixed retry.
  function retry() {
    source.close();
    clearTimeout(next);
    report(false);
    next = setTimeout(connect, Math.min(30000, 1000 * 2 ** failures++));
  }
  connect();
  return () => {
    clearTimeout(next);
    clearTimeout(outage);
    source.close();
  };
}
