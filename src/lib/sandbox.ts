import { convexTest } from "convex-sandbox";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import type { View } from "./live";

// One in-memory Convex runtime per tab. Never send a visitor's text to a model.
const db = convexTest(schema, import.meta.glob(["../../convex/{intros,delivery,provider,drafting}.ts", "../../convex/_generated/api.js"]));
let token = "web:" + crypto.randomUUID();
export async function request(path: string, init?: RequestInit) {
  const params = new URL(path, location.href).searchParams;
  const body = init?.body ? JSON.parse(String(init.body)) : null;
  const employee = body?.employee ?? params.get("employee");
  if (body?.op === "ask") return Response.json({intent:"answer", person:"", text:"This public demo runs offline. Open the referral in Viktor DM to edit the draft, or watch the AI walkthrough in the guide."});
  if (body?.op === "connect") await db.action(api.provider.connect, {token, employee});
  else if (body?.op === "reset") token = "web:" + crypto.randomUUID();
  else if (body) await db.mutation(api.intros.command, {...body, token});
  return Response.json(await db.query(api.intros.view, {token, employee, sales: params.has("sales")}));
}
// Memory has no subscriptions, and reading it costs nothing.
export function watch(path: string, update: (view: View) => void) {
  let last: string;
  const read = async () => {
    const next = await (await request(path)).text();
    if (next !== last) update(JSON.parse((last = next)));
  };
  read();
  const timer = setInterval(read, 250);
  return () => clearInterval(timer);
}
