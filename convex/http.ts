import { httpRouter } from "convex/server";
import { z } from "zod";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { remoteMode } from "./provider";

const http = httpRouter();
const field = z.string().trim().min(1).max(1000);
const event = z.object({
  account: field,
  recipient: field,
  messageId: field,
  body: field,
});
http.route({
  path: "/network/incoming",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const secret = process.env.INTRO_WEBHOOK_KEY;
    if (
      !remoteMode() ||
      !secret ||
      req.headers.get("authorization") !== `Bearer ${secret}`
    )
      return new Response(null, { status: 401 });
    const parsed = event.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return new Response(null, { status: 400 });
    const accepted = await ctx.runMutation(
      internal.intros.incoming,
      parsed.data,
    );
    return new Response(null, { status: accepted ? 204 : 503 });
  }),
});
export default http;
