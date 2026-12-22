# Warm intros

[Launch post](LAUNCH.md) · [One-page README](demo/Warm-Intros-README.pdf) · [Launch video](VIDEO.md) · [Uncut browser run](demo/Browser-run.mp4)

https://github.com/user-attachments/assets/6493b249-70bd-44b3-9976-426845e84ede

Without a Convex URL, the site runs the Convex functions in memory in your browser. Each tab starts fresh, with fictional people and template drafts. [DEPLOY.md](DEPLOY.md) covers the hosted setup. The browser run shows the full app with GPT-6.2 Sol enabled.

Use Node 22.13+ and run `npm ci`, then `npm run backend` and `npm run dev` in separate terminals. `npm test` exercises the Convex workflows. The browser sandbox works without credentials. The optional [Slack app](slack/README.md) sends real Slack DMs in a separate workspace. LinkedIn, enrichment, credits and bookings stay simulated.

## Try it

Connect as Nina from the [#general post](LAUNCH.md). Open Maya’s profile. With AI enabled, ask **Viktor Job** “Why Maya over Jo?” then “Shorter, mention Brightside and keep the offer.” Review and save the rewrite in the DM. Asking alone doesn’t change a scheduled message.

The demo starts on a Thursday at 10:20 AM, and the clock in the top bar runs in real time. **Skip** moves it to the next thing that happens: the send, Maya’s reply, her booking, Friday’s digest, then the weekly recap. **60×** plays the same wait instead, 15 minutes in 15 seconds, and drops back to 1× when Viktor needs you. Viktor’s DM keeps one message per event, in order with your chat, and only the newest message about someone has buttons. Approve a reply with Sam’s calendar before skipping to the booking, then check **#wins**. Viktor also posts the call time in #sales and hands Sam a summary in the Sales inbox, where Sam marks the deal won and the bonus paid. A skippable tour walks through the same path. Switch employees or reset from the top bar, and use Demo controls to simulate objections.

## Who owns each step

SvelteKit gives each browser a workspace cookie and streams that workspace’s changes from Convex, so the page never polls or connects to Convex itself. Slack chat and edits live in the tab. Convex stores referrals, events, drafts and receipts. The role switcher simulates identity. The employee approves replies because the prospect sees their name. If a meeting request goes unanswered for four hours, Viktor flags it internally without messaging the prospect. Sales reads shared, sent referrals, takes booked calls, and marks deals won and bonuses paid. One rule in `convex/handoff.ts` keeps private threads out of the inbox, #sales posts, handoff summaries and Sales actions. Employees can hide a thread until a call is booked, and confirm first once Sam’s link is out. Claude also reads every message a prospect sends, to tell a polite no, a question and a yes to a call apart. An explicit “stop” closes the thread at once without waiting for it, and simple rules take over when AI is off. The simulated Cal.com picks a free weekday slot in Sam’s London calendar, in the week or on the day the prospect asked for, and reports it with the same event the real one sends. The $100 credit per converted referral is a demo assumption, not a real payout.

The fictional team has 40 people. Everyone except Sam has 30 to 60 LinkedIn connections, drawn from shared employers, schools and communities. Edit them in [`convex/world`](convex/world/people.ts) and the channel history in [`src/lib/messages.ts`](src/lib/messages.ts).

**Why the intro doesn’t mention the $100.** Viktor leaves it out of the messages he drafts. The intro is one person writing to someone they know about a specific problem, and opening with a bonus would make it read like an ad. The company pays the bonus, not the prospect, and only if they become a customer. The tradeoff is that someone could feel misled if they find out later, so employees should answer honestly when asked. Some places require paid referrals to be disclosed, so check the rules before sending real messages.

Each account imports its own connections and company facts. Convex claims each provider person ID once per workspace. Nina can take over Leo’s unsent intro to Maya because they worked together, but never after a veto, privacy choice or delivery reservation. Opt-outs and prior contact follow the person. Customer exclusions follow the company. Missing facts, irrelevant roles and competitors stay out. The 15-minute veto starts when Slack accepts the preview or the browser shows it in the DM. Saving edits or resuming starts a fresh window.

## How it picks people

Each connection gets a score out of 100. Claude reads the job title, because a word list misses titles such as “Agency founder”. [`convex/roles.ts`](convex/roles.ts) saves each answer, so a title is only paid for once, and falls back to simple rules when AI is off. The points themselves are plain arithmetic. **Connection** is worth 50: working together, for how long, and how recently they were in touch. **Fit** is worth 30: role, team size and industry, set in [`convex/icp.ts`](convex/icp.ts). **Timing** is worth 20: a post about the problem, a new job or hiring, counted in full for 30 days and half until 90. The highest score goes first. When two teammates know the same person, only the connection score decides who sends.

**Using the real Cal.com.** Bookings go through one layer, [`convex/calendar.ts`](convex/calendar.ts). Set `INTRO_CALENDAR=cal` and `CAL_WEBHOOK_SECRET` in Convex, then point a Cal.com webhook for created and rescheduled bookings at `https://<deployment>.convex.site/calendar/webhook` with the same secret. The link then carries a tag that tells us who booked. This is tested against the payload in Cal.com’s docs, not yet with a real account, and cancellations aren’t handled.

Opt-outs, people a teammate already contacted, customers, competitors, students, other roles and unverified companies are ruled out whatever their score. There is no minimum score, so weak matches wait at the end of the queue. **Why these people?** in the DM shows every score, its reasons and who was ruled out.

## What Viktor posts on his own

On weekdays at 9:00 AM he DMs each employee who he’d introduce that day, with the draft, and who is still waiting on them. If a reply waits four hours, he nudges. A booking goes to **#wins**. Fridays at 4:00 PM **#general** gets the leaderboard and payouts. He stays quiet when there is nothing new. These posts are templates and never call the model.

Coworkers only see shared threads. Keeping a thread private, or disconnecting, also takes it out of #wins and out of recaps that were already posted. Sharing it again brings them back, but a referral that was private when it booked is never announced.

Each workspace has one demo clock. Every wait is a Convex scheduled function that a speed change reschedules, so messages keep the time they were due even when you skip past them. Slack and gateway workspaces have no demo clock and none of these posts.

## What can go wrong

Convex keeps openers from one LinkedIn account at least 24 hours apart and reserves one send per turn. In the browser demo they also go out only from 9 AM to 5 PM on weekdays, office time. Slack and gateway workspaces don’t store a time zone yet, so add one before live sends. Try **Scenarios → Send and lose receipt**: the simulator accepts the message, then Viktor checks the receipt instead of sending again. Duplicate events have no effect. New messages invalidate old drafts. Clear refusals stop outreach. A meeting request gets Sam’s calendar with employee approval. Asking for an example in chat doesn’t.

LinkedIn can restrict or ban accounts for unauthorized automation, even at low volume. Use an approved integration and stop on provider warnings. Set `OUTREACH_ENABLED=false` in Convex to block new sends across accounts. Already submitted messages cannot be recalled. Stale titles, company aliases and incorrect CRM data can cause bad matches. Recheck exclusions before live sends.

Before onboarding 100 employees, replace workspace scans with indexed queues per company and inbox, paginate threads, and throttle imports and generation to provider capacity. Alert Sales on unresolved receipts. Compare bookings per sent intro by opener, watching opt-outs and vetoes. Private threads never count toward Sales totals, so those results are directional.

## Limits on the public demo

A hosted Convex deployment refuses every call until it has a secret that only the web server and the Slack worker know. Create one with `openssl rand -hex 32`. Set it as `INTRO_SERVER_SECRET` with `npx convex env set INTRO_SERVER_SECRET` and as a server-only variable in Vercel. Never give it a `PUBLIC_` or `VITE_` prefix. A backend on your machine works without it, and then has no limits.

Changing that secret locks out the web server and the worker until all three have the new one, and nobody can skip or pause an intro meanwhile. Set `OUTREACH_ENABLED=false` in Convex first, and back to `true` when all three match. An intro that came due in between isn't sent. It goes out 15 minutes after its owner pauses and resumes.

Older backend code can't run on data this version has written, because its schema rejects the new fields. To undo a bad release, deploy a fix on top or keep the current `schema.ts` with the older code.

| Limit                                            | Allows                                       | Then                                   |
| ------------------------------------------------ | -------------------------------------------- | -------------------------------------- |
| Network, any `/demo` request or `/admin` sign-in | 240 per minute and 3,000 per UTC day         | Refused before Convex                  |
| Session, per minute                              | 12 actions that can start work, bursts of 20 | Asks the visitor to wait               |
| Network, per minute                              | 40 of those actions, bursts of 60            | Asks the visitor to wait               |
| Network, per UTC day                             | 300 of those actions                         | Asks the visitor to come back tomorrow |
| Session, per UTC day                             | 40 model calls                               | Templates and a notice                 |
| Everyone, per UTC day                            | 2,000 model calls, or `INTRO_DAILY_AI_CALLS` | Templates and a notice                 |

Convex enforces every row but the first in [limits.ts](convex/limits.ts), before each model call. Failed calls count, because Anthropic may bill them. New code that calls the model must reserve the call there first. Set `MODEL_ENABLED=false` in Convex to stop every model call at once. Any value except `true` does the same.

A higher `INTRO_DAILY_AI_CALLS` takes effect at midnight UTC. To reopen a spent budget sooner, run `npx convex run --component rateLimiter lib:resetRateLimit '{"name":"dailyCalls"}'`. Also set a spend limit in the Anthropic Console, which holds even if this code has a bug.

The web server enforces the first row, because Convex shuts a deployment off after too many calls in a day and calls it refuses may count. One open tab renews its stream about three times a minute, and each click is another request. Each Vercel instance counts on its own, so also add a firewall rule, which covers all of them:

```sh
npx vercel firewall rules add "Limit /demo" --condition '{"type":"path","op":"eq","value":"/demo"}' --action rate_limit --rate-limit-window 600 --rate-limit-requests 2400 --rate-limit-keys ip
npx vercel firewall publish
```

Neither limit covers someone who sends junk straight to the Convex URL. Those calls can’t reach the model, but they can use up the daily Convex calls.

`/demo` answers 429 when one session or network sends too much, and 503 when Convex itself is unavailable, including after a daily shutoff. Running out of AI budget is neither: the page keeps loading and uses templates.

On Vercel, [BotID](https://vercel.com/docs/botid) checks every `POST /demo` that passes those limits and needs no key. It is on when the build runs on Vercel. If the check itself fails, the request is refused.

## Provider boundary

The demo uses `mock`. The [HTTP gateway contract](convex/GATEWAY.md) exercises the same engine with a test double. It requires an authorized upstream integration and authenticated client before live use. No LinkedIn account is connected.

## Optional AI

Convex writes drafts, ranks replies and answers chat with Claude Haiku 5.5. Set the key with `npx convex env set ANTHROPIC_API_KEY`, which prompts for the value. Only Convex reads it: never add it to Vercel, the [Slack worker](slack/README.md) or a file in this repo. Set `MODEL_ENABLED=false` in Convex to stop all model calls. Each generation can incur charges. Chat sends the employee’s question, recent context, fictional samples and their queue, including private items, to the model. Without a model, use the labeled templates and manual controls.

Reset the demo and connect LinkedIn to generate a fresh draft. Viktor writes each opener only when that person is next in line. If Claude is unavailable or returns an invalid draft, Viktor labels the fallback template. Existing previews never change underneath you.

The model gets fictional writing samples, a prospect profile and up to five messages from that thread. It writes the personal part of an opener, drafts questions, or ranks approved replies for topics like pricing, privacy and scheduling. Openers that invent facts, sound like sales copy or miss the employee’s voice are dropped for the template. Openers never mention the employee’s $100 bonus, but employees can add it when they edit a draft. When a shared referral books, the model also gets up to 20 messages from that thread to write Sam’s handoff. Convex controls sending, product claims and calendar eligibility. Intent detection uses English heuristics and can miss nuance. Review the wording before approving.

`/admin` shows today’s calls, estimated spend, fallback rate, latency and recent failures in UTC. Run `npx convex env set ADMIN_PASSWORD "$(openssl rand -hex 24)"` to open it, then sign in with that password and any username. Passwords under 16 characters keep it closed. A hosted deployment also needs `INTRO_SERVER_SECRET`, so nobody can guess the password against Convex directly. After five wrong passwords a network is refused, then gets one more try every three minutes. Calls refused by the AI budget count as limited and cost nothing. It stores counts, timings and a hashed session, never message text. It needs a Convex deployment, so it has nothing to show in the browser sandbox.
