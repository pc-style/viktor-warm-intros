import { ConvexClient } from "convex/browser";
import type { FunctionArgs } from "convex/server";
import { api } from "../../convex/_generated/api";

const encoder = new TextEncoder();
// One connection to Convex serves every open stream, and closes with the last one.
const streams = new Set<object>();
let shared: ConvexClient | undefined;
// Hosts cap how long a response may run, 30 seconds on Vercel. End before that.
const lifetime = 25000;

// TOPIC: Live updates (real time, streaming, no refresh, server-sent events)
// WHY: The server subscribes to Convex and passes changes on, so the browser never needs the
// server secret.
// The browser gets this stream only. The workspace token and Convex stay here.
export function live(url: string, args: FunctionArgs<typeof api.intros.view>) {
  let stop = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(stream) {
      const convex = (shared ??= new ConvexClient(url));
      const send = (event: string, data: unknown) =>
        stream.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      let up: boolean | undefined;
      const view = convex.onUpdate(
        api.intros.view,
        args,
        (state) => send("view", state),
        (e) => {
          // The full message can quote the workspace token.
          const id = /\[Request ID: \w+\]/.exec(e.message)?.[0] ?? "";
          console.error("Live view failed", id);
          stop();
          stream.close();
        },
      );
      const link = convex.subscribeToConnectionState((state) => {
        if (state.isWebSocketConnected !== up)
          send("link", (up = state.isWebSocketConnected));
      });
      const expiry = setTimeout(() => {
        send("renew", null);
        stop();
        stream.close();
      }, lifetime);
      streams.add(stream);
      stop = () => {
        if (!streams.delete(stream)) return;
        clearTimeout(expiry);
        link();
        view();
        if (streams.size) return;
        shared = undefined;
        convex.close();
      };
    },
    cancel: () => stop(),
  });
  return new Response(body, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "private,no-store,no-transform",
      "x-accel-buffering": "no",
    },
  });
}
