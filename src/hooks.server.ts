import { dev } from "$app/env";
import type { Handle, HandleServerError } from "@sveltejs/kit/hooks";

// The page's script policy is in vite.config.ts, where SvelteKit can add its nonce.
const headers = {
  "referrer-policy": "same-origin",
  "x-content-type-options": "nosniff",
  "cross-origin-opener-policy": "same-origin",
  "permissions-policy": "camera=(), geolocation=(), microphone=()",
};

export const handle: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);
  for (const [name, value] of Object.entries(headers))
    response.headers.set(name, value);
  // Dev previews are shown inside other pages. Production never is.
  if (!dev) {
    response.headers.set("x-frame-options", "DENY");
    response.headers.append(
      "content-security-policy",
      "frame-ancestors 'none'",
    );
  }
  return response;
};

// The browser gets SvelteKit's generic message. Convex errors can quote a visitor's
// text and workspace token, so production logs only fields that cannot hold either.
export const handleError: HandleServerError = ({ kind, error, event }) => {
  if (kind !== "unknown") return;
  if (dev) return console.error(error);
  const failure = error instanceof Error ? error : undefined;
  const cause = failure?.cause as { code?: unknown } | undefined;
  console.error("Request failed", {
    method: event.request.method,
    route: event.route.id,
    error: failure?.name ?? typeof error,
    code: typeof cause?.code === "string" ? cause.code : undefined,
    convexRequest: /\[Request ID: (\w+)\]/.exec(failure?.message ?? "")?.[1],
  });
};
