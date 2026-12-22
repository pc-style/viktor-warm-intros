# What still feels fake

These are the problems a Viktor PM or a hiring manager would hit in the first few minutes. I found them by clicking through the live site as Nina, Leo and Alex, then checking the code. Small copy and feedback fixes are already in this branch, so everything below is still open.

Each item names the file and a fix. The agent in brackets is the branch whose brief covers it.

## Fix these first

### 1. Two intros can go out 15 minutes apart

The post promises one message a day. The limit counts UTC calendar days, so it resets at midnight UTC. On the live site Maya's intro was set for 11:48 PM and Jo's for 12:07 AM. That is 1 AM in Warsaw and 4 PM in San Francisco. It would also message people in the middle of the night.

- File: `convex/intros.ts`, `schedule`, the `previewed` op and `slot`
- Fix: require 24 hours since the last opener from that account, and only send between 9 AM and 5 PM in the employee's time zone. [`agent/time-proactive`]

### 2. The clock doesn't agree with itself

Sam's post always says 10:14 AM under "Today", even if you open the page at 8 AM. Viktor's DMs and the LinkedIn messages have no time at all. Jumping ahead 15 minutes changes nothing you can see.

- Files: `src/routes/+page.svelte` (Sam's post), `src/lib/workspace.ts` (every `time`), `src/lib/Slack.svelte` ("Today"), `convex/schema.ts` (messages)
- Fix: set the channel times relative to page load. Save `at: now(session)` on each message when it's recorded and show it. Don't use `_creationTime`, because it ignores the demo clock. [`agent/time-proactive`]

### 3. Viktor's DM is one message that keeps rewriting itself

The draft turns into the sent thread, then into the booking. Your chat with Viktor always sits below it, even when you wrote it first. The Job chat does the same: under "Monday 11:49 PM" it ends up saying Northline signed. A real Slack DM is a list of separate messages.

- File: `src/routes/+page.svelte`, the `dm` branch, the `conversation` snippet and `.joblog`
- Fix: post a new message for each event (draft, sent, reply, booked, signed) in time order, mixed with the chat. Buttons stay on the newest one. [`agent/slack-fidelity` or `agent/time-proactive`]

### 4. Nothing tells you Maya replied

I sat in #random while Maya replied. The sidebar, the Activity icon and the tab title didn't change. The whole product depends on Nina noticing that reply.

- File: `src/lib/Slack.svelte`, `entry` and `nav`
- Fix: bold "Viktor" with a red count, add a dot on Activity and put "(1)" in the tab title until she opens the DM. [`agent/live-updates`]

### 5. A booked call can be hidden from Sales

Leo can choose "Keep private" after Rosa books. She disappears from the Sales inbox while Leo's DM still says Sam will take it from here.

- File: `convex/intros.ts`, the `private` op
- Fix: once Sam's link is sent, ask first: "Sam needs this thread for the call. Hide it anyway?" Once it's booked, don't offer it. [`agent/sales-inbox`]

### 6. The message box is cut off on the first screen

With the guide open, the page is taller than the window at 1360×850, so the message box and send button run off the bottom. Demo controls make it worse.

- Files: `src/routes/+page.svelte` (`.frame`), `src/lib/Slack.svelte` (`.workspace`)
- Fix: replace the `calc(100dvh - …)` heights with flex. I injected the CSS below at 1360×850 and 390×844 and the message box fit both times. Drop the `!important`s when you edit the original rules. [`agent/mobile`]

```css
#v { height: 100dvh; display: flex; flex-direction: column; }
#v .frame { flex: 1; min-height: 0 !important; }
#v .frame:not(.sl) main { height: auto !important; }
#v .frame.sl { display: flex; flex-direction: column; }
#v .frame.sl .workspace { flex: 1; height: auto !important; min-height: 0 !important; }
```

## The messages don't sound like people yet

### 7. Nina's opener has a broken sentence

"reminded me of our Fridays at Brightside" has no subject. "want to see a first draft from Viktor?" never says what Viktor is, and Maya hasn't heard of it.

- File: `convex/voice.ts`, `opening`
- Fix: "hey Maya! how are you putting together weekly client reports at Northline? i still remember our Fridays at Brightside. i work on Viktor now and it can draft one from the campaign numbers. want to see?" [`agent/drafting-voice`]

### 8. Maya answers a question nobody asked

The opener asks how she puts reports together. She says "haha yep, still Fridays". This shows up whenever the scripted reply is used.

- File: `convex/intros.ts`, `prospectStep`
- Fix: "haha still every Friday. we're down to one page now though. can it use our own template? happy to take a look" [`agent/ai-prospects`]

### 9. The suggested replies dodge the question

Maya asks if Viktor can use her template. Two of the three replies ignore that and still end with "Sam can show you what I mean" and a link: "which section matters most? Sam can show you what I mean: …"

- Files: `convex/conversation.ts` (`template` case), `convex/voice.ts` (`invite`)
- Fix: answer first in all three, such as "should do, but let's try a blank copy first". Shorten Nina's line to "Sam can show you:". Leo's "if you'd like to compare notes" is wrong for a demo, so use "Here's Sam's calendar if you want to see it:". [`agent/viktor-chat`, `agent/drafting-voice`]

### 10. "See an example" shows Nina's real contact before she connects

It writes to Maya, by name, before Viktor has access to LinkedIn. Leo gets Rosa and Alex gets Ben. A minute later the real draft to the same person says something else.

- File: `convex/voice.ts`, each `example`
- Fix: use a name that isn't in anyone's connections, such as Tom. [`agent/drafting-voice`]

### 11. The intro doesn't say Nina gets paid

Decided: the messages Viktor drafts don't mention the $100. The README explains why. If a prospect asks directly, the suggested replies should answer honestly. Today they dodge the question.

- File: `convex/conversation.ts`, `decision` and `replies`
- Fix: recognize questions about a bonus or commission, and answer yes. [`agent/ai-prospects`]

## Steps that are missing

### 12. Connecting LinkedIn takes one click and no permission

There is no sign-in and no list of what Viktor can do. This is the riskiest permission in the product, and the demo skips it. Results are also instant.

- File: `src/routes/+page.svelte`, the Connect buttons
- Fix: show a short pretend consent step: read your connections, send one message a day, disconnect anytime. Then show a few seconds of real progress. [`agent/onboarding`]

### 13. Nina has five connections

Viktor checks 5 for Nina, 2 for Leo and 3 for Alex. Maya's profile says 500+. Dana appears as "Founder at Unknown".

- File: `convex/provider.ts`, `people`
- Fix: import a few dozen people per employee and rule most of them out. Give Dana a company that can't be verified, or show "Founder, company not listed". [`agent/fictional-world`]

### 14. Skip can't be undone

One wrong click on "Skip Maya" drops the best lead for good. There is no undo here or in "My referrals".

- File: `convex/intros.ts`, the `skip` op
- Fix: add an `unskip` op that clears `blocked` when it's "Skipped", and an Undo button next to "Okay, I won't message Maya." [`agent/viktor-chat`]

### 15. The booking has no time

"Maya booked a call with Sam" never says when. Sam's inbox doesn't either.

- Files: `convex/intros.ts` (`booked`), Sales inbox in `src/routes/+page.svelte`
- Fix: save a slot such as "Tue 2:30 PM" and show it in both places. [`agent/sales-inbox`]

## Buttons and text that don't match what happens

### 16. Viktor suggests a question it can't answer

On the public site the hint offers "Who did you rule out?", then Viktor says "This public demo runs offline." The answer is already on the page.

- File: `src/lib/sandbox.ts`
- Fix: answer from the queue without a model. If that isn't ready, hide the hint in the sandbox. [`agent/viktor-chat`]

### 17. The guide points to a button that isn't there

After Ben's intro is sent, the guide says "Use Jump to reply". Ben never replies, so the button is hidden. On the Job page it keeps saying "Open Viktor DM to pick up your referrals", whatever you're doing.

- File: `src/routes/+page.svelte`, the guide
- Fix: for Ben, say "Ben doesn't write back. Most people don't." Write separate lines for the Job page. [`agent/onboarding`]

### 18. Some Viktor controls only look right

These labels come from the real Viktor app, so a Viktor PM will try them. "Browse jobs" opens Activity. "Spaces" opens the Sales inbox. "Smart" is plain text. The smile adds one fixed emoji. The plus adds a person's name.

- File: `src/routes/+page.svelte`, `composerSlot`, `.rail` and the Jobs sidebar
- Fix: give "Browse jobs" a short list of other jobs and "Smart" a real menu, or remove them. Move the Sales inbox out of "Spaces". [`agent/slack-fidelity`]

### 19. The team talks about the launch before it happens

Sam launches at 10:14 AM. Leo asks who takes over referral threads at 9:06, and tells Nina about Maya at 9:31.

- File: `src/lib/workspace.ts`
- Fix: move the #sales thread to 10:26, 10:31 and 10:34 and Leo's DM to 10:21. Keep the #wins post earlier, since it explains why Sam is launching. [`agent/fictional-world`]

### 20. Smaller things

| What you see | File | Fix |
| --- | --- | --- |
| Nina reads "Nina and Maya worked together. They were teammates at Brightside" on her own LinkedIn | `src/lib/LinkedIn.svelte` | "You both worked at Brightside" |
| Sales sees "Question first" and "Example first" with no explanation | `src/routes/+page.svelte`, `outcomes` | "Opened with a question" and "Opened with an example" |
| Leo and Alex change avatar color between the sidebar and their own messages | `src/routes/+page.svelte`, `.portrait` | Share the `color` map from `Slack.svelte` |
| Teammates never answer a DM | `src/lib/Slack.svelte`, `send` | Show them as away, or give each one reply |
| Search lists the channel but not the message that matched | `src/lib/Slack.svelte`, `matches` | Show the matching line under the channel |
| Refreshing the page erases referrals but keeps your channel messages | `src/lib/sandbox.ts` | Keep both or clear both |
| The walkthrough link opens a file page on GitHub | `src/routes/+page.svelte`, the guide | Play the video in the page |
