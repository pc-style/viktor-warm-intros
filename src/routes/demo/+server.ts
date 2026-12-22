import { ConvexHttpClient } from "convex/browser";
import { ConvexError } from "convex/values";
import { json, error, type RequestHandler } from "@sveltejs/kit";
import { z } from "zod";
import { api } from "../../../convex/_generated/api";
import { employees, type Employee } from "../../../convex/team";

const client = new ConvexHttpClient(
  process.env.PUBLIC_CONVEX_URL || "http://127.0.0.1:3210",
);
// Only GET gives up on a hung Convex. A POST can wait on the model, and retrying it
// could repeat an action.
const reader = new ConvexHttpClient(client.url, {
  fetch: (input, init) =>
    fetch(input, { ...init, signal: AbortSignal.timeout(5000) }),
});
const result = async (
  token: string,
  sales: boolean,
  employee: Employee,
  convex = client,
) =>
  json(await convex.query(api.intros.view, { token, sales, employee }), {
    headers: { "cache-control": "private,no-store" },
  });
export const GET: RequestHandler = async ({ cookies, url }) => {
  let token = cookies.get("intro");
  if (!token) {
    token = "web:" + crypto.randomUUID();
    cookies.set("intro", token, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: url.protocol === "https:",
    });
  }
  const employee = z
    .enum(employees)
    .safeParse(url.searchParams.get("employee") ?? "Nina");
  if (!employee.success) error(400);
  try {
    return await result(
      token,
      url.searchParams.has("sales"),
      employee.data,
      reader,
    );
  } catch (e) {
    if (e instanceof Error && e.name === "TimeoutError")
      error(503, "Convex timed out");
    throw e;
  }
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
export const POST: RequestHandler = async ({ cookies, request, url }) => {
  const token = cookies.get("intro");
  if (!token || request.headers.get("content-type") !== "application/json")
    error(400);
  const body = await request.json();
  if (body?.op === "ask") {
    const question = z
      .object({
        employee: z.enum(employees),
        focus: z.string().max(80),
        message: z.string().trim().min(1).max(1200),
        recent: z.array(z.string().max(800)).max(4),
      })
      .safeParse(body);
    if (!question.success) error(400);
    return json(
      await client.action(api.drafting.ask, { ...question.data, token }),
    );
  }
  const data = payload.safeParse(body);
  if (!data.success) error(400);
  try {
    if (data.data.op === "reset") {
      await client.mutation(api.intros.command, {
        token,
        employee: data.data.employee,
        op: "reset",
      });
      cookies.set("intro", "web:" + crypto.randomUUID(), {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        secure: url.protocol === "https:",
      });
      return json(null);
    }
    if (data.data.op === "connect") {
      await client.action(api.provider.connect, {
        token,
        employee: data.data.employee,
      });
    } else
      await client.mutation(api.intros.command, {
        token,
        ...data.data,
        event: data.data.event ?? crypto.randomUUID(),
      });
  } catch (e) {
    if (e instanceof ConvexError) error(409, "Conversation changed");
    throw e;
  }
  return result(token, false, data.data.employee);
};
