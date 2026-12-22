import { ConvexHttpClient } from "convex/browser";
import { error } from "@sveltejs/kit";
import { isRateLimitError } from "@convex-dev/rate-limiter";
import { api } from "../../../convex/_generated/api";
import { caller, failed, flood } from "../../lib/server/visitor";
import type { PageServerLoad } from "./$types";

export const csr = false;
const client = new ConvexHttpClient(
  process.env.PUBLIC_CONVEX_URL || "http://127.0.0.1:3210",
);

// The browser's own password prompt (HTTP Basic, any username) carries the
// password. Convex holds ADMIN_PASSWORD, decides, and counts wrong guesses.
export const load: PageServerLoad = async ({
  request,
  setHeaders,
  getClientAddress,
}) => {
  setHeaders({
    "cache-control": "private,no-store",
    "x-robots-tag": "noindex,nofollow",
  });
  const [, encoded] =
    request.headers.get("authorization")?.match(/^Basic (.+)$/i) ?? [];
  if (encoded && flood(getClientAddress())) error(429, "Too many requests");
  const login = Buffer.from(encoded ?? "", "base64").toString();
  const now = new Date();
  const usage =
    encoded &&
    (await client
      .mutation(api.usage.today, {
        ...caller(getClientAddress()),
        password: login.slice(login.indexOf(":") + 1),
        day: now.toISOString().slice(0, 10),
      })
      .catch((e) => {
        if (!isRateLimitError(e)) return void failed(e);
        const seconds = Math.ceil(e.data.retryAfter / 1000);
        setHeaders({ "retry-after": String(seconds) });
        error(
          429,
          `Too many wrong passwords. Try again in ${Math.ceil(seconds / 60)} min.`,
        );
      }));
  if (!usage) {
    setHeaders({ "www-authenticate": 'Basic realm="admin", charset="UTF-8"' });
    error(401, "Unauthorized");
  }
  return { ...usage, now };
};
