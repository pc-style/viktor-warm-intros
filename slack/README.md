# Run Warm Intros in Slack

1. In a test workspace, [create an app](https://api.slack.com/apps?new_app=1) **From a manifest**. Paste [manifest.json](manifest.json) in the JSON tab. Install it under **OAuth & Permissions**. The app only needs slash commands, posting and messages sent directly to the bot.
2. Under **Basic Information → App-Level Tokens**, generate a token with `connections:write`. Supply that token as `SLACK_APP_TOKEN` and the **Bot User OAuth Token** from OAuth & Permissions as `SLACK_BOT_TOKEN` in the worker's private environment. Never commit either. Optional: set `SLACK_SALES_IDS` to comma-separated Slack member IDs allowed to DM `inbox` for a shared snapshot. Previously delivered Slack snapshots remain in Slack after a privacy change.
3. Run the Convex backend in mock mode and one `npm run slack` worker with Node 22.13+ and `PUBLIC_CONVEX_URL` pointing at the same backend. If that backend has an `INTRO_SERVER_SECRET`, give the worker the same value. Socket Mode needs outbound internet, no public webhook. Keep `.slack/state.sqlite` private and persistent. It stores account assignments, a random workspace key and notification checkpoints. An outage between a Slack post and checkpoint can duplicate a notification, not the LinkedIn send.
4. Run `/warm-intros` for a private invitation. The first three people to opt in play Nina, Leo and Alex. Nobody is enrolled automatically. The bot never posts to channels on startup. For a team launch, invite the app to your test channel and use `/warm-intros launch` as an allowlisted Sales member.

DM `status`, `why Maya?`, `skip Maya`, `undo`, `show Maya`, `pause` or `resume`. The clock starts after Slack accepts a preview. Saving a new opener resets it. To avoid waiting 15 minutes, DM `fast forward Maya`. **Why these people?** under a preview opens the scores and who was ruled out. With AI on, Maya, Rosa and Jo answer what was actually sent: Maya is keen, Rosa is careful with confidential notes and Jo is lukewarm. Without it they follow a short script. Ben never answers. AI drafts or ranks the employee's options. Only an employee can approve replies. No real LinkedIn messages or calendar reservations are made.

Reply in a preview thread: “Why her over Jo?” or “Make it shorter and drop the pitch.” Review the proposed wording in Slack before saving. A rewrite request alone does not stop the clock. Use Skip or Pause to veto immediately. SQLite keeps up to two recent question/answer pairs per employee and thread. Disconnect clears this context, not Slack’s own history.

## Optional AI

The worker holds no model key. It asks Convex, which calls Claude Haiku 5.5 when `ANTHROPIC_API_KEY` is set there. See [Optional AI](../README.md#optional-ai). Keep the demo private: triggering new drafts can incur API charges.

With AI on, Convex sends Anthropic the employee’s question, recent context, writing samples, and their own queue including private items. Drafts send one prospect’s context at a time. If generation fails, draft templates and explicit Slack controls still work.
