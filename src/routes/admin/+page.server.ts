import { ConvexHttpClient } from "convex/browser";
import { error } from "@sveltejs/kit";
import { api } from "../../../convex/_generated/api";
import type { PageServerLoad } from "./$types";

export const csr = false;
const client = new ConvexHttpClient(
  process.env.PUBLIC_CONVEX_URL || "http://127.0.0.1:3210",
);

// The browser's own password prompt (HTTP Basic, any username) carries the
// password. Convex holds ADMIN_PASSWORD and decides.
export const load: PageServerLoad = async ({ request, setHeaders }) => {
  setHeaders({
    "cache-control": "private,no-store",
    "x-robots-tag": "noindex,nofollow",
  });
  const [, encoded] =
    request.headers.get("authorization")?.match(/^Basic (.+)$/i) ?? [];
  const login = Buffer.from(encoded ?? "", "base64").toString();
  const now = new Date();
  const usage =
    encoded &&
    (await client.query(api.usage.today, {
      password: login.slice(login.indexOf(":") + 1),
      day: now.toISOString().slice(0, 10),
    }));
  if (!usage) {
    setHeaders({ "www-authenticate": 'Basic realm="admin", charset="UTF-8"' });
    error(401, "Unauthorized");
  }
  return { ...usage, now };
};
