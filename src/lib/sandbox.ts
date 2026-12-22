import { convexTest } from "convex-sandbox";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";

// One in-memory Convex runtime per tab. Never send a visitor's text to a model.
const db = convexTest(schema, import.meta.glob(["../../convex/{intros,delivery,provider,drafting,limits,replies,sales}.ts", "../../convex/_generated/api.js"]));
let token = "web:" + crypto.randomUUID();
export async function request(path: string, init?: RequestInit) {
  const params = new URL(path, location.href).searchParams;
  const body = init?.body ? JSON.parse(String(init.body)) : null;
  const employee = body?.employee ?? params.get("employee");
  if (body?.op === "ask") {
    // No model is configured here, so ask() answers from the queue without a network call.
    const {focus, recent, message} = body;
    return Response.json(await db.action(api.drafting.ask, {token, employee, focus, recent, message}));
  }
  if (body?.op === "connect") await db.action(api.provider.connect, {token, employee});
  else if (body?.op === "reset") token = "web:" + crypto.randomUUID();
  else if (["won", "paid"].includes(body?.op)) {
    await db.mutation(api.sales.update, {token, employee, person: body.person, op: body.op});
    return Response.json(await db.query(api.intros.view, {token, employee, sales: true}));
  }
  else if (body) await db.mutation(api.intros.command, {...body, token});
  return Response.json(await db.query(api.intros.view, {token, employee, sales: params.has("sales")}));
}
