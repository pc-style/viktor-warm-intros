import bolt from "@slack/bolt";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { ConvexHttpClient } from "convex/browser";
import { bridge, welcome } from "./bridge.ts";

const {
  SLACK_BOT_TOKEN: token,
  SLACK_APP_TOKEN: appToken,
  SLACK_SALES_IDS = "",
  PUBLIC_CONVEX_URL,
} = process.env;
if (!token?.startsWith("xoxb-") || !appToken?.startsWith("xapp-"))
  throw Error("Set SLACK_BOT_TOKEN and SLACK_APP_TOKEN. See slack/README.md.");
const app = new bolt.App({ token, appToken, socketMode: true });
const { team_id: team } = await app.client.auth.test();
if (!team) throw Error("Install the app in a single Slack workspace.");
mkdirSync(".slack", { recursive: true, mode: 0o700 });
const db = new DatabaseSync(".slack/state.sqlite");
const salesIds = SLACK_SALES_IDS.split(",")
  .map((id) => id.trim())
  .filter(Boolean);
const bot = bridge(
  db,
  team,
  new ConvexHttpClient(PUBLIC_CONVEX_URL ?? "http://127.0.0.1:3210"),
  app.client,
  salesIds,
);
async function run(user, ...args) {
  try {
    await bot.handle(user, ...args);
  } catch {
    await bot.say(
      user,
      "I couldn’t apply that change. Check “status” or ask me to show the latest draft.",
    );
  }
}
app.command("/warm-intros", async ({ command, ack }) => {
  if (command.team_id !== team) return ack();
  const launch = command.text.trim() === "launch";
  if (launch && !salesIds.includes(command.user_id))
    return ack("Only the pilot’s Sales leads can post a channel invitation.");
  await ack({
    response_type: launch ? "in_channel" : "ephemeral",
    text: "Warm Intros · simulated LinkedIn",
    blocks: welcome,
  });
});
app.message(async ({ message, body }) => {
  if (
    body.team_id !== team ||
    message.channel_type !== "im" ||
    message.bot_id ||
    message.subtype ||
    !message.user ||
    !message.text
  )
    return;
  await run(
    message.user,
    "message",
    "[]",
    undefined,
    message.text,
    message.thread_ts,
  );
});
app.action(/^intro_/, async ({ ack, action, body }) => {
  await ack();
  if (body.team?.id !== team || action.type !== "button") return;
  await run(
    body.user.id,
    action.action_id.slice(6),
    action.value,
    body.trigger_id,
  );
});
app.view("intro_save", async ({ ack, body, view }) => {
  await ack();
  if (body.team?.id !== team) return;
  await run(
    body.user.id,
    "save",
    view.private_metadata,
    undefined,
    view.state.values.copy.body.value,
  );
});
app.error(async () => console.warn("Slack could not process an event."));
await app.start();
console.log("Warm Intros is listening in Socket Mode. Try /warm-intros.");
while (true) {
  await bot.sync();
  await wait(2500);
}
