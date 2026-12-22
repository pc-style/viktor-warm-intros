import { ConvexHttpClient } from "convex/browser";
import { ConvexError } from "convex/values";
import { json, error, type RequestHandler } from "@sveltejs/kit";
import { z } from "zod";
import { api } from "../../../convex/_generated/api";
import { employees, type Employee } from "../../../convex/team";
import { live } from "../../lib/live.server";
import { isRateLimitError } from "@convex-dev/rate-limiter";
import {
  caller,
  failed,
  flood,
  human,
  session,
  sessionCookie,
} from "../../lib/server/visitor";

const client = new ConvexHttpClient(
  process.env.PUBLIC_CONVEX_URL || "http://127.0.0.1:3210",
);
// Only GET gives up on a hung Convex. A POST can wait on the model, and retrying it
// could repeat an action.
const reader = new ConvexHttpClient(client.url, {
  fetch: (input, init) =>
    fetch(input, { ...init, signal: AbortSignal.timeout(5000) }),
});
const result = (
  token: string,
  sales: boolean,
  employee: Employee,
  convex = client,
) =>
  convex
    .query(api.intros.view, {
      secret: caller().secret,
      token,
      sales,
      employee,
    })
    .then(
      (view) =>
        json(view, { headers: { "cache-control": "private,no-store" } }),
      failed,
    );
export const GET: RequestHandler = async ({
  cookies,
  request,
  url,
  getClientAddress,
}) => {
  const refused = flood(getClientAddress());
  if (refused) return refused;
  let token = session(cookies);
  if (!token) {
    token = "web:" + crypto.randomUUID();
    cookies.set(sessionCookie, token, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: url.protocol === "https:",
    });
  }
  const employee = z
    .enum(employees)
    .safeParse(url.searchParams.get("employee") ?? "Nina");
  if (employee.success && request.headers.get("accept") === "text/event-stream")
    return live(client.url, {
      secret: caller().secret,
      token,
      sales: url.searchParams.has("sales"),
      employee: employee.data,
    });
  if (!employee.success) error(400);
  return result(token, url.searchParams.has("sales"), employee.data, reader);
};
const payload = z
  .object({
    op: z.string(),
    employee: z.enum(employees),
    person: z.string().optional(),
    text: z.string().max(1000).optional(),
    revision: z.number().optional(),
    original: z.string().max(1000).optional(),
    event: z.uuid().optional(),
  })
  .strict();
export const POST: RequestHandler = async ({
  cookies,
  request,
  url,
  getClientAddress,
}) => {
  const refused = flood(getClientAddress());
  if (refused) return refused;
  const token = session(cookies);
  if (!token || request.headers.get("content-type") !== "application/json")
    error(400);
  if (!(await human()))
    error(
      403,
      "I couldn’t confirm there’s a person in this browser. Reload the page and try again.",
    );
  const from = caller(getClientAddress());
  const body = await request.json();
  if (body?.op === "ask") {
    const question = z
      .object({
        employee: z.enum(employees),
        focus: z.string().max(80),
        message: z.string().trim().min(1).max(1200),
        recent: z.array(z.string().max(800)).max(12),
      })
      .safeParse(body);
    if (!question.success) error(400);
    return client
      .action(api.drafting.ask, { ...question.data, ...from, token })
      .then((answer) => json(answer), failed);
  }
  const data = payload.safeParse(body);
  if (!data.success) error(400);
  try {
    if (data.data.op === "reset") {
      await client.mutation(api.intros.command, {
        ...from,
        token,
        employee: data.data.employee,
        op: "reset",
      });
      cookies.set(sessionCookie, "web:" + crypto.randomUUID(), {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: url.protocol === "https:",
      });
      return json(null);
    }
    const { op, person = "", employee } = data.data;
    if (op === "won" || op === "paid") {
      await client.mutation(api.sales.update, {
        secret: from.secret,
        token,
        employee,
        person,
        op,
      });
      return await result(token, true, employee);
    }
    if (data.data.op === "connect") {
      await client.action(api.provider.connect, {
        ...from,
        token,
        employee: data.data.employee,
        demoClock: true,
      });
    } else
      await client.mutation(api.intros.command, {
        ...from,
        token,
        ...data.data,
        event: data.data.event ?? crypto.randomUUID(),
      });
  } catch (e) {
    if (e instanceof ConvexError && !isRateLimitError(e))
      error(409, "Conversation changed");
    return failed(e);
  }
  return result(token, false, data.data.employee);
};
