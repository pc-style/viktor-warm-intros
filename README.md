# Warm intros

[Launch post](LAUNCH.md) · [One-page README](demo/Warm-Intros-README.pdf) · [51-second walkthrough](demo/Warm-Intros.mp4) · [Uncut browser run](demo/Browser-run.mp4)

The public sandbox runs the Convex functions in memory in your browser. Each tab starts fresh, with fictional people and template drafts. The recordings show the full app with GPT-6.2 Sol enabled.

Use Node 22.13+ and run `npm ci`, then `npm run backend` and `npm run dev` in separate terminals. `npm test` exercises the Convex workflows. The browser sandbox works without credentials. The optional [Slack app](slack/README.md) sends real Slack DMs in a separate workspace. LinkedIn, enrichment, credits and bookings stay simulated.

## Try it

Connect as Nina from the [#general post](LAUNCH.md). Open Maya’s profile. With AI enabled, ask **Viktor Job** “Why Maya over Jo?” then “Shorter, mention Brightside and keep the offer.” Review and save the rewrite in the DM. Asking alone doesn’t change a scheduled message.

The demo starts on a Thursday at 10:20 AM, and the clock in the top bar runs in real time. **Skip** moves it to the next thing that happens: the send, Maya’s reply, her booking, Friday’s digest, then the weekly recap. **60×** plays the same wait instead, 15 minutes in 15 seconds, and drops back to 1× when Viktor needs you. Viktor’s DM keeps one message per event, in order with your chat, and only the newest message about someone has buttons. Approve a reply with Sam’s calendar before skipping to the booking, then check **#wins** and the Sales inbox. Demo controls let you switch employees, simulate objections or start over.

## Who owns each step

SvelteKit gives each browser a workspace cookie. Slack chat and edits live in the tab. Convex stores referrals, events, drafts and receipts. The role switcher simulates identity. The employee approves replies because the prospect sees their name. If a meeting request goes unanswered for four hours, Viktor flags it internally without messaging the prospect. Sales reads shared, sent referrals and takes booked calls. The $100 credit per converted referral is a demo assumption, not a real payout.

Each account imports its own connections and company facts. Convex claims each provider person ID once per workspace. Nina can take over Leo’s unsent intro to Maya because they worked together, but never after a veto, privacy choice or delivery reservation. Opt-outs and prior contact follow the person. Customer exclusions follow the company. Missing facts, irrelevant roles and competitors stay out. The 15-minute veto starts when Slack accepts the preview or the browser shows it in the DM. Saving edits or resuming starts a fresh window.

## What Viktor posts on his own

On weekdays at 9:00 AM he DMs each employee who he’d introduce that day, with the draft, and who is still waiting on them. If a reply waits four hours, he nudges. A booking goes to **#wins**. Fridays at 4:00 PM **#general** gets the leaderboard and payouts. He stays quiet when there is nothing new. These posts are templates and never call the model.

Coworkers only see shared threads. Keeping a thread private, or disconnecting, also takes it out of #wins and out of recaps that were already posted. Sharing it again brings them back, but a referral that was private when it booked is never announced.

Each workspace has one demo clock. Every wait is a Convex scheduled function that a speed change reschedules, so messages keep the time they were due even when you skip past them. Slack and gateway workspaces have no demo clock and none of these posts.

## What can go wrong

Convex keeps openers from one LinkedIn account at least 24 hours apart and reserves one send per turn. In the browser demo they also go out only from 9 AM to 5 PM on weekdays, office time. Slack and gateway workspaces don’t store a time zone yet, so add one before live sends. Try **Scenarios → Send and lose receipt**: the simulator accepts the message, then Viktor checks the receipt instead of sending again. Duplicate events have no effect. New messages invalidate old drafts. Clear refusals stop outreach. A meeting request gets Sam’s calendar with employee approval. Asking for an example in chat doesn’t.

LinkedIn can restrict or ban accounts for unauthorized automation, even at low volume. Use an approved integration and stop on provider warnings. Set `OUTREACH_ENABLED=false` in Convex to block new sends across accounts. Already submitted messages cannot be recalled. Stale titles, company aliases and incorrect CRM data can cause bad matches. Recheck exclusions before live sends.

Before onboarding 100 employees, replace workspace scans with indexed queues per company and inbox, paginate threads, and throttle imports and generation to provider capacity. Alert Sales on unresolved receipts. Compare bookings per sent intro by opener, watching opt-outs and vetoes. Private threads never count toward Sales totals, so those results are directional.

## Provider boundary

The demo uses `mock`. The [HTTP gateway contract](convex/GATEWAY.md) exercises the same engine with a test double. It requires an authorized upstream integration and authenticated client before live use. No LinkedIn account is connected.

## Optional AI

For the recorded experience, set `INTRO_OPENAI_KEY` privately in Convex and, if used, the [Slack worker](slack/README.md). Both default to `gpt-6.2-sol`. Keep the sandbox private. Each generation can incur charges. Chat sends the employee’s question, recent context, fictional samples and their queue, including private items, to the model. Without a model, use the labeled templates and manual controls.

For local inference instead, install [llama.cpp](https://github.com/ggml-org/llama.cpp/releases) and run this alongside Convex (about 2.5 GB):

```sh
llama-server -hf unsloth/Qwen3-4B-Instruct-2507-GGUF:Q4_K_M --host 127.0.0.1 --port 8093 -np 2 -c 8192 --no-webui
```

In another terminal, run `npx convex env set INTRO_MODEL_URL http://127.0.0.1:8093/v1/chat/completions`. Reset the demo and connect LinkedIn to generate fresh drafts. If the server is unavailable or returns an invalid draft, Viktor labels the fallback template. Existing previews never change underneath you.

The model gets fictional writing samples, a prospect profile and up to five messages from that thread. It drafts questions or ranks approved replies for topics like pricing, privacy and scheduling. Convex controls sending, product claims and calendar eligibility. Intent detection uses English heuristics and can miss nuance. Review the wording before approving.
