<script lang="ts">
  import { onMount, tick } from "svelte";
  import {
    ArrowUp,
    MessageSquare,
    ListTree,
    Send,
    SlidersHorizontal,
    Plus,
    Smile,
    Plug,
    Compass,
    LoaderCircle,
    ArrowRight,
    History,
    Ellipsis,
    Star,
    RotateCcw,
    Briefcase,
    Inbox,
    LayoutGrid,
    Check,
    Pause,
    Play,
  } from "@lucide/svelte";
  import Slack from "../lib/Slack.svelte";
  import type { FunctionReturnType } from "convex/server";
  import type { api } from "../../convex/_generated/api";
  import "./app.css";
  import { team, employees, type Employee } from "../../convex/team";
  import { voices } from "../../convex/voice";
  import { validCalendar } from "../../convex/conversation";
  import LinkedIn from "../lib/LinkedIn.svelte";
  const sandbox = import.meta.env.VITE_SANDBOX === "true";
  async function request(path: string, init?: RequestInit) {
    if (sandbox) return (await import("../lib/sandbox")).request(path, init);
    return fetch(path, init);
  }
  let guide = $state(true);
  let employee = $state<Employee>("Nina");
  let workspace = $state<ReturnType<typeof Slack>>();
  let trail = $state(["general"]),
    position = $state(0);
  type View = FunctionReturnType<typeof api.intros.view>;
  type ContactRow = NonNullable<View>["contacts"][number];
  let profileId = $state("");
  let data = $state<View>(null),
    page = $state("general"),
    selected = $state(""),
    busy = $state(true),
    problem = $state(""),
    example = $state(false),
    editing = $state(false),
    draft = $state(""),
    original = $state(""),
    draftKey = $state(""),
    sim = $state(false),
    reply = $state(""),
    config = $state(false),
    details = $state("");
  const sales = $derived(page === "sales"),
    slack = $derived(
      !sales && page !== "job" && page !== "activity" && page !== "chat",
    ),
    connected = $derived(!!data?.connected);
  const contacts = $derived(data?.contacts ?? []),
    profile = $derived(contacts.find((c) => c._id === profileId)?.profile),
    next = $derived(contacts.find((c) => c.due)),
    current = $derived(
      contacts.find((c) => c.profile.id === selected) ??
        contacts.find(
          (c) => c.pending || c.choices.length || (c.drafting && c.revision),
        ) ??
        next ??
        contacts.find((c) => !c.revision && !c.blocked) ??
        contacts.find((c) => c.revision),
    );
  const key = $derived(`${current?._id}:${current?.revision}`);
  type Answer = FunctionReturnType<typeof api.drafting.ask>;
  type Turn = {
    question: string;
    answer?: Answer;
    original?: string;
    revision?: number;
  };
  let chats = $state<Record<string, Turn[]>>({}),
    question = $state(""),
    controlsOpen = $state(false),
    lastMessage = $state<HTMLDivElement>();
  const turns = $derived(chats[employee] ?? []);
  const discussionRows = $derived(
    turns.map((turn) => ({
      turn,
      a: turn.answer,
      target: contacts.find((c) => c.profile.name === turn.answer?.person),
    })),
  );
  const asking = $derived(!!turns.length && !turns.at(-1)?.answer);
  const hint = $derived(
    current?.due ? "Make it shorter" : "Who did you rule out?",
  );
  const skipped = $derived(contacts.filter((c) => c.blocked && !c.revision));
  const ruledOut = $derived(
    skipped.filter((c) => c.blocked !== "Skipped").length,
  );
  let clock = $state(Date.now()),
    input = $state<HTMLTextAreaElement>();
  function insert(text: string) {
    question = (question + text).slice(0, 1200);
    input?.focus();
  }
  const first = (c: ContactRow) => c.profile.name.split(" ")[0];
  function outcome(c: ContactRow) {
    const name = first(c);
    if (c.won)
      return `${c.profile.company} signed up. That’s $100 in demo credit for you.`;
    if (c.booked)
      return `${name} booked a call with Sam. He’ll take it from here.`;
    if (c.rejected)
      return `Okay, I won’t send ${name} any of those replies.`;
    switch (c.status) {
      case "Opted out":
        return `${name} asked us to stop, so I won’t message them again.`;
      case "Not interested":
        return `${name} passed. I won’t follow up.`;
      case "Outreach stopped":
        return `Stopped. I won’t message ${name} again.`;
      case "Link sent":
        return `Sent Sam’s booking link. Waiting for ${name} to pick a time.`;
      case "Sent":
        return `Sent from your LinkedIn. If ${name} replies, you’ll see it here.`;
      default:
        return c.status;
    }
  }
  function exclusion(c: ContactRow) {
    const name = first(c);
    switch (c.blocked) {
      case "Skipped":
        return `You skipped ${name}.`;
      case "Opted out":
        return `${name} asked not to be contacted, so I left them out.`;
      case "Already contacted by a teammate":
        return `Someone here already messaged ${name}, so I left them out.`;
      case "Hold · unverified company":
        return `I couldn’t verify ${name}’s company, so I left them out.`;
      case "Existing customer":
        return `${c.profile.company} is already a customer, so I left ${name} out.`;
      case "Competitor":
        return `I left ${name} out because ${c.profile.company} competes with us.`;
      case "Outside target role":
        return `${name} isn’t in a leadership or sales role, so I skipped them.`;
      default:
        return `I left ${name} out of the queue.`;
    }
  }
  async function ask() {
    if (asking || !question.trim() || !connected || sales) return;
    const owner = employee,
      before = contacts,
      message = question.trim();
    const recent = turns
      .slice(-2)
      .flatMap((t) => [t.question.slice(0, 800), t.answer?.text ?? ""]);
    const focus = current?.profile.id ?? "";
    question = "";
    chats[owner] = [...turns.slice(-9), { question: message }];
    const turn = chats[owner].at(-1)!;
    await tick();
    lastMessage?.scrollIntoView({ block: "nearest" });
    try {
      const response = await request("/demo", {
        method: "POST",
        signal: AbortSignal.timeout(25000),
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          op: "ask",
          employee: owner,
          focus,
          message,
          recent,
        }),
      });
      if (!response.ok) throw Error();
      const result: Answer = await response.json();
      const target = before.find((c) =>
        result.person
          ? c.profile.name === result.person
          : c.profile.id === focus,
      );
      turn.original = target?.opener;
      turn.revision = target?.revision;
      turn.answer = {
        ...result,
        person: target?.profile.name ?? result.person,
      };
    } catch {
      turn.answer = {
        intent: "answer",
        person: "",
        text: "I couldn’t answer that just now. Nothing changed, and you can still edit or skip drafts here.",
      };
    }
    await tick();
    if (owner === employee) lastMessage?.scrollIntoView({ block: "nearest" });
  }
  function edit(c: ContactRow, text: string) {
    selected = c.profile.id;
    original = c.opener;
    draft = text;
    draftKey = `${c._id}:${c.revision}`;
    editing = true;
    tick().then(() =>
      document
        .querySelector<HTMLTextAreaElement>("textarea.draft-edit")
        ?.focus(),
    );
  }
  const proposed = $derived(
    draftKey === key ? draft : (current?.choices[0] ?? ""),
  );
  const outcomes = $derived(
    ["question", "example"].map((variant) => {
      const sent = contacts.filter((c) => c.variant === variant && c.revision);
      return {
        label: variant === "question" ? "Question first" : "Example first",
        sent: sent.length,
        interested: sent.filter((c) => c.interested).length,
        booked: sent.filter((c) => c.booked).length,
      };
    }),
  );
  let seq = 0,
    keepProblem = 0,
    note = $state(""),
    edited = $state<Record<string, boolean>>({}),
    resetId = $state(0);
  // The 1.2 second poll clears its own error, so hold a failed action long enough to read.
  function fail(op: string, text: string) {
    problem = text;
    keepProblem = op === "previewed" ? 0 : Date.now() + 6000;
  }
  async function load() {
    const id = ++seq;
    try {
      const response = await request(
        `/demo?employee=${employee}` + (sales ? "&sales" : ""),
      );
      if (!response.ok) throw Error();
      const state = await response.json();
      if (seq === id) {
        data = state;
        if (Date.now() > keepProblem) problem = "";
      }
    } catch {
      problem = "Couldn’t refresh. Retrying…";
    } finally {
      if (id === seq) busy = false;
    }
  }
  let visible = $state(false);
  const dmState = $derived(`${key}:${current?.status}`);
  $effect(() => {
    if (page !== "dm") return;
    const state = dmState;
    tick().then(() => {
      if (page === "dm" && state === dmState && !editing)
        (
          document.querySelector(".approval") ??
          document.querySelector(".thread-start")
        )?.scrollIntoView({ block: "nearest" });
    });
  });
  $effect(() => {
    const c = current;
    if (
      page !== "dm" ||
      !visible ||
      busy ||
      data?.paused ||
      !c?.awaitingPreview ||
      c.blocked ||
      c.drafting ||
      c.pending ||
      c.revision ||
      problem
    )
      return;
    const frame = requestAnimationFrame(() => {
      if (!document.hidden) run("previewed", c, c.opener);
    });
    return () => cancelAnimationFrame(frame);
  });
  onMount(() => {
    employee =
      employees.find((e) => e === sessionStorage.getItem("employee")) ?? "Nina";
    const visibility = () => (visible = !document.hidden);
    visibility();
    document.addEventListener("visibilitychange", visibility);
    let fetching = false;
    async function refresh() {
      if (fetching) return;
      fetching = true;
      try {
        await load();
      } finally {
        fetching = false;
      }
    }
    refresh();
    const timer = setInterval(() => {
      clock = Date.now();
      if (!busy && visible) refresh();
    }, 1200);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  });
  async function switchEmployee(e: Employee) {
    if (busy || employee === e) return;
    busy = true;
    employee = e;
    question = "";
    trail = ["general"];
    position = 0;
    sessionStorage.setItem("employee", e);
    data = null;
    page = "general";
    selected = reply = draft = draftKey = details = note = "";
    sim = editing = config = example = false;
    await load();
    if (connected) show("dm");
  }
  async function show(p: string, id = "", move = 0) {
    if (busy) return;
    if (move) position += move;
    else if (
      !["sales", "job", "activity", "chat"].includes(p) &&
      trail[position] !== p
    ) {
      trail.splice(++position, trail.length, p);
    }
    workspace?.closePanel();
    const change = (p === "sales") !== sales;
    reply = "";
    selected =
      id ||
      (!change && ["dm", "chat", "job", "activity"].includes(p)
        ? (current?.profile.id ?? "")
        : "");
    page = p;
    config = sim = editing = false;
    problem = note = "";
    details = "";
    if (change) {
      data = null;
      busy = true;
      await load();
    }
  }
  async function run(op: string, c = current, text?: string) {
    if (busy) return;
    busy = true;
    seq++;
    problem = "";
    try {
      const res = await request("/demo", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          op,
          employee,
          person: c?.profile.id,
          revision: c?.revision,
          original: op === "edit" ? original : undefined,
          text,
          event: crypto.randomUUID?.(),
        }),
      });
      if (!res.ok) {
        fail(
          op,
          res.status === 409
            ? "That thread just changed. Check the latest message and try again."
            : "That didn’t go through. Check the thread before you try again.",
        );
        return;
      }
      data = await res.json();
      if (op === "edit") edited[c!._id] = true;
      if (op !== "previewed")
        note =
          op === "skip"
            ? `Okay, I won’t message ${first(c!)}.`
            : op === "edit"
              ? "Saved. You’ve got a fresh 15 minutes."
              : op === "customer"
                ? `${c!.profile.company} is already a customer, so I dropped ${first(c!)}.`
                : "";
      sim = config = false;
      if (
        ![
          "private",
          "share",
          "pause",
          "resume",
          "remind",
          "previewed",
        ].includes(op)
      ) {
        editing = false;
        draftKey = draft = "";
      }
      if (["reset", "disconnect"].includes(op)) {
        question = "";
        if (op === "reset") chats = {};
        else delete chats[employee];
        trail = ["general"];
        position = 0;
        if (op === "reset") {
          sessionStorage.removeItem("employee");
          sessionStorage.removeItem("workspace");
          resetId++;
          employee = "Nina";
        }
        page = "general";
        example = false;
        selected = "";
        reply = "";
      } else if (op === "connect" || op === "skip" || op === "customer") {
        if (trail[position] !== "dm")
          trail.splice(++position, trail.length, "dm");
        page = "dm";
        selected = "";
      } else if (
        [
          "jump",
          "timeout",
          "inbound",
          "approve",
          "check",
          "book",
          "convert",
          "remind",
        ].includes(op)
      ) {
        page = "dm";
        selected = c?.profile.id ?? "";
        reply = "";
      }
    } catch {
      fail(op, "That didn’t go through. Check the thread before you try again.");
    } finally {
      busy = false;
    }
  }
  function format(ms: number) {
    const minutes = Math.ceil(
      (ms - Math.max(Date.now(), clock) - (data?.offset ?? 0)) / 60000,
    );
    const local = new Date(ms).toLocaleString("en-US", {
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
    });
    return minutes <= 0
      ? "shortly"
      : minutes <= 60
        ? `in ${minutes} min (${local})`
        : `on ${local}`;
  }
  const activity = $derived(
    contacts
      .filter((c) => !c.blocked || c.revision)
      .map((c) => ({
        name: c.profile.name,
        id: c.profile.id,
        status: c.status,
        reason: c.reason,
      })),
  );
</script>

<svelte:head>
  <title>Warm intros · Viktor</title><link rel="icon" href="/bot.webp" />
</svelte:head>
{#snippet composerSlot()}
  {#if !slack && !question && !asking}<button
      class="suggestion"
      onclick={() => insert(hint)}
    >
      {hint}
    </button>{/if}
  <form
    class={slack ? "write ask" : "composer ask"}
    onsubmit={(e) => {
      e.preventDefault();
      ask();
    }}
  >
    <textarea
      bind:this={input}
      aria-label="Message Viktor"
      placeholder={asking
        ? "Viktor is working…"
        : slack
          ? "Message Viktor"
          : "Add to what I’m doing"}
      rows="1"
      maxlength="1200"
      bind:value={question}
      onkeydown={(e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          ask();
        }
      }}></textarea>
    <div class="r foot">
      {#if !slack}
        {#if current}<button
            type="button"
            title="Add {current.profile.name} to message"
            onclick={() => insert(current?.profile.name + " ")}
          >
            <Plus />
          </button>{/if}
        <button type="button" title="Add a smile" onclick={() => insert(" 🙂")}>
          <Smile />
        </button>
        <small class="dim">Smart</small>
      {:else if !question && !asking}<button
          type="button"
          class="hint"
          onclick={() => insert(hint)}
        >
          {hint}
        </button>{/if}
      <button
        class="end primary"
        disabled={!question.trim() || asking}
        aria-label="Send to Viktor"
      >
        {#if slack}<Send />{:else}<ArrowUp />{/if}
      </button>
    </div>
  </form>
{/snippet}
{#snippet discussion()}
  {#each discussionRows as { turn, a, target }, i}
    <div class="exchange">
      {#if slack}<div class="post">
          {#if employee === "Nina"}<img src="/nina.webp" alt="" />{:else}<span
              class="portrait">{employee[0]}</span
            >{/if}
          <div class="copy">
            <strong>{team[employee]}</strong>
            <div>{turn.question}</div>
          </div>
        </div>{:else}<div class="mine">{turn.question}</div>{/if}
      <div class="post">
        <img src="/bot.webp" alt="" />
        <div class="copy">
          <strong>Viktor</strong>
          <div class={{ bubble: !slack }} aria-live="polite">
            {#if !a}<span class="dim">Thinking…</span>
            {:else if a.intent === "answer"}{a.text}
            {:else if a.intent === "pause"}{data?.paused
                ? "New intros are paused."
                : "Pause new intros? You can still answer existing threads."}
            {:else if !target}Which person did you mean?
            {:else if a.intent === "rewrite"}<div>
                For {target.profile.name}, I’d try:
              </div>
              <div class="quote">{a.text}</div>
            {:else if a.intent === "private"}Keep {a.person} out of the Sales inbox?
            {:else if a.intent === "skip"}Skip {a.person}? I won’t until you confirm.
            {:else}{a.person} · {target.status}{/if}
            {#if a && i === turns.length - 1 && a.intent !== "answer"}<div
                class="r actions"
              >
                {#if a.intent === "pause" && !data?.paused}<button
                    class="outline"
                    onclick={() => run("pause")}
                  >
                    Pause intros
                  </button>
                {:else if target}
                  {#if a.intent === "rewrite" && !editing && target.revision === turn.revision && target.opener === turn.original && !target.pending && (target.choices.length || (target.due && !data?.paused))}
                    <button
                      class="outline"
                      disabled={busy}
                      onclick={async () => {
                        await show("dm", target.profile.id);
                        edit(target, a.text);
                      }}
                    >
                      Review draft
                    </button>
                    <small>
                      {target.due
                        ? "The original still goes out unless you save this one."
                        : "Nothing goes out until you approve it."}
                    </small>
                  {:else if a.intent === "private" && !target.private}<button
                      class="outline"
                      onclick={() => run("private", target)}
                    >
                      Keep private
                    </button>
                  {:else if a.intent === "skip" && !target.blocked && !target.revision && !target.pending}<button
                      class="outline"
                      onclick={() => run("skip", target)}
                    >
                      Skip {a.person}
                    </button>
                  {:else if !target.blocked}<button
                      class="outline"
                      onclick={() => show("dm", target.profile.id)}
                    >
                      Open latest thread
                    </button>
                  {:else}{target.status}{/if}
                {/if}
              </div>{/if}
          </div>
        </div>
      </div>
    </div>
  {/each}
  <div bind:this={lastMessage}></div>
{/snippet}
{#snippet profileButton(c: ContactRow)}
  <button
    class="outline profile-button"
    aria-haspopup="dialog"
    onclick={() => (profileId = c._id)}
  >
    Show LinkedIn profile
  </button>
{/snippet}
{#snippet identity(c: ContactRow)}
  <span>
    <b>{c.profile.name}</b> · {c.profile.role} at {c.profile.company}{sales
      ? ` · via ${c.profile.employee}`
      : ""}
  </span>
  {@render profileButton(c)}
{/snippet}
{#snippet controls(c: ContactRow)}
  <div class="r actions">
    {#if !c.revision && !c.pending && !c.blocked}
      {#if c.due && !editing && !data?.paused}<button
          class="primary"
          onclick={() => edit(c, c.opener)}
        >
          Edit intro
        </button>{/if}
      <button class="outline" onclick={() => run("skip", c)}>
        Skip {c.profile.name.split(" ")[0]}
      </button>{/if}
    <button
      class="outline"
      onclick={() => run(data?.paused ? "resume" : "pause")}
    >
      {#if data?.paused}<Play />Resume intros{:else}<Pause />Pause intros{/if}
    </button>
    <button
      class="outline"
      onclick={() => run(c.private ? "share" : "private", c)}
    >
      {c.private ? "Share with Sales" : "Keep private"}
    </button>
    <button class="outline" onclick={() => show("job")}>My referrals</button>
    {#if c.private}<small>Sales can’t see this thread.</small>{/if}
  </div>
{/snippet}
{#snippet conversation(c: ContactRow)}
  <div class="r person">
    {@render identity(c)}
  </div>
  {#each c.history as m}<div class="quoted">
      <b>{m.incoming ? c.profile.name : c.profile.employee}</b>
      <div>{m.body}</div>
    </div>{/each}
  {#if c.pending && !c.revision}<div class="quoted">{c.opener}</div>{/if}
  {#if c.pending === "dispatching"}<div class="dim" role="status">
      Sending to {first(c)}…
    </div>
  {:else if c.pending}LinkedIn didn’t confirm this one. It may have gone
    through, so I won’t resend it until I know.
    <div class="r actions">
      <button class="outline" onclick={() => run("check", c)}>
        Check again
      </button>
      <button class="outline" onclick={() => run("stop", c)}>
        Stop messaging {first(c)}
      </button>
    </div>
  {:else if c.choices.length}
    <div class="approval">
      <div class="dim">
        <History />
        {c.ranked
          ? "AI-ranked replies"
          : c.source === "model"
            ? "AI draft"
            : "From a template"} · {c.reminder
          ? "Still waiting on you after 4 hours"
          : "Waiting for approval"}
      </div>
      <b>Reply to {c.profile.name}</b> from your LinkedIn
      {#if editing && draftKey === key}<textarea
          class="draft-edit"
          aria-label="Reply"
          maxlength="1000"
          bind:value={draft}></textarea>{:else}<div class="draft">
          {proposed}
        </div>{/if}
      {#if !validCalendar(proposed, !!c.ending)}<p role="alert">
          {c.ending
            ? "Keep Sam’s booking link as it was, just once."
            : `Take the booking link out. ${first(c)} hasn’t asked for it.`}
        </p>{/if}
      {#if c.ending && validCalendar(proposed, false)}<button
          class="outline"
          onclick={() => edit(c, proposed.trim() + c.ending)}
        >
          Add Sam’s calendar
        </button>{/if}
      <div class="r actions">
        <button
          class="primary"
          disabled={busy ||
            !proposed.trim() ||
            !validCalendar(proposed, !!c.ending)}
          onclick={() => run("approve", c, proposed)}
        >
          Approve & send
        </button><button class="reject" onclick={() => run("reject", c)}>
          Reject
        </button><button
          class="outline"
          onclick={() => {
            draft = proposed;
            draftKey = key;
            editing = !editing;
          }}
        >
          {editing ? "Done" : "Edit"}
        </button>
      </div>
      <div class="others">
        Other replies{c.ending ? " · Each includes Sam’s booking link" : ""}
      </div>
      {#each c.choices as option}{#if option !== proposed}<button
            class="choice"
            onclick={() => {
              draft = option;
              draftKey = key;
              editing = false;
            }}
          >
            <span>{option.replace(c.ending, "")}</span><b>Use reply</b>
          </button>{/if}{/each}
    </div>
  {:else}<div class={["decision", { quiet: c.blocked || c.rejected }]}>
      {outcome(c)}
    </div>
    {#if c.rejected}<button class="outline" onclick={() => run("restore", c)}>
        Review again
      </button>{/if}{/if}
  {#if !c.blocked}{@render controls(c)}{:else if c.revision}<button
      class="outline"
      onclick={() => run(c.private ? "share" : "private", c)}
    >
      {c.private ? "Share with Sales" : "Keep private"}
    </button>{/if}
{/snippet}
{#if profile}
  <LinkedIn {profile} close={() => (profileId = "")} />
{/if}
<div id="v">
  <div class="r top">
    <small>Demo · No real sends</small>
    <button class={{on: guide}} aria-pressed={guide} onclick={() => guide = !guide}>Guide</button>
    <button class={{ on: page === "general" }} onclick={() => show("general")}>
      #general
    </button>
    {#if connected}<button
        class={{ on: page === "dm" }}
        onclick={() => show("dm")}
      >
        Viktor DM
      </button><button
        class={{ on: page === "job" || page === "chat" }}
        onclick={() => show("chat", current?.profile.id)}
      >
        Viktor Job
      </button>{/if}<button class={{ on: sales }} onclick={() => show("sales")}>
      Sales inbox
    </button>
    <button
      class="end"
      aria-expanded={controlsOpen}
      onclick={() => {
        controlsOpen = !controlsOpen;
        sim = false;
      }}
    >
      <SlidersHorizontal />Demo controls
    </button>
    {#if connected && !editing && page === "dm" && current && !current.blocked && !current.pending}
      {#if current.due && current === next && !data?.paused}<button
          class="on"
          onclick={() => run("jump", next)}
        >
          Jump to send <ArrowRight />
        </button>
      {:else if current.revision === 1 && current.profile.id !== "ben"}<button
          class="on"
          onclick={() => run("advance")}
        >
          Jump to reply <ArrowRight />
        </button>
      {:else if current.linkSent && !current.booked && !current.history.at(-1)?.incoming}<button
          class="on"
          onclick={() => run("book")}
        >
          Jump to booking <ArrowRight />
        </button>{/if}{/if}
  </div>
  {#if guide}
    <div class="r guide">
      <img src="/bot.webp" width="24" height="24" alt="Viktor" />
      <div aria-live="polite">
        {#if sales}
          {current?.booked ? "Sam has the call and the full thread. Try another employee in Demo controls." : "Sales sees shared conversations here. The employee approves replies in Viktor DM."}
        {:else if !connected}
          You’re {team[employee]}. Choose <b>Connect & start intros</b> in #general to try a simulated LinkedIn account.
        {:else if page !== "dm"}
          Open <b>Viktor DM</b> to pick up your referrals.
        {:else if data?.paused}Resume intros when you’re ready. You’ll get a fresh 15 minutes.
        {:else if current?.booked}Booked. Open <b>Sales inbox</b> to see what Sam gets.
        {:else if current?.linkSent}Use <b>Jump to booking</b> to see the handoff to Sam.
        {:else if current?.choices.length}Pick or edit a reply. Only you can send it.
        {:else if current?.revision === 1}Use <b>Jump to reply</b> or try your own response in Demo controls.
        {:else if current?.due}Check the profile or edit the intro. <b>Jump to send</b> skips the 15-minute wait.
        {:else if current?.blocked || !current}Try another employee or reset in Demo controls.
        {:else}Follow the conversation below. You can switch employees in Demo controls.{/if}
      </div>
      <a href="https://github.com/pc-style/viktor-warm-intros/blob/main/demo/Warm-Intros.mp4" target="_blank" rel="noreferrer">AI walkthrough ↗</a>
      <button aria-label="Close guide" onclick={() => guide = false}>×</button>
    </div>
  {/if}
  {#if controlsOpen}<div class="r simulator">
      <select
        aria-label="View as employee"
        disabled={busy}
        value={employee}
        onchange={(event) =>
          switchEmployee(event.currentTarget.value as Employee)}
      >
        {#each employees as e}<option value={e}>{team[e]}</option>{/each}
      </select>
      {#if connected && !editing && page === "dm" && current && !current.blocked && !current.pending}
        {#if current.due && current === next && !data?.paused}<button
            onclick={() => (sim = !sim)}
          >
            Scenarios
          </button>
        {:else if current.booked && !current.won}<button
            onclick={() => run("convert")}
          >
            Simulate customer
          </button>
        {:else if current.revision && !current.booked}<button
            class="on"
            onclick={() => (sim = !sim)}
          >
            Simulate reply
          </button>{#if current.ending && !current.reminder}<button
              onclick={() => run("remind")}
            >
              Preview 4h reminder
            </button>{/if}{#if current.linkSent}<button
              onclick={() => run("book")}
            >
              Simulate booking
            </button>{/if}{/if}{/if}
      <button onclick={() => run("reset")}><RotateCcw />Reset</button>
    </div>{/if}
  {#if problem}<div class="notice" role="alert">{problem}</div>{/if}
  {#if sim && current && !editing}<div class="r simulator">
      {#if current.due}<button class="on" onclick={() => run("timeout", next)}>
          Send and lose receipt
        </button><button class="on" onclick={() => run("customer", current)}>
          Already a customer
        </button>{:else}<input
          aria-label="Prospect reply"
          maxlength="1000"
          bind:value={reply}
          placeholder="Write as {current.profile.name}"
        /><button
          class="on"
          onclick={() =>
            run(
              "inbound",
              current,
              reply.trim() ||
                (current.profile.id === "maya"
                  ? "can it use our own reporting template? happy to take a look"
                  : "I’d love to see it. Can we schedule a demo?"),
            )}
        >
          {reply.trim() ? "Send reply" : "Interested"}
        </button><button
          onclick={() =>
            run("inbound", current, "No thanks, please remove me.")}
        >
          Opt out
        </button>{/if}
    </div>{/if}
  <div class={["frame", { sl: slack }]}>
    {#if slack}
      {#key employee + resetId}<Slack
          bind:this={workspace}
          back={position > 0
            ? () => show(trail[position - 1], "", -1)
            : undefined}
          forward={position + 1 < trail.length
            ? () => show(trail[position + 1], "", 1)
            : undefined}
          {employee}
          {page}
          {show}
          {connected}
          {activity}
          {composerSlot}
          paused={!!data?.paused}
        >
          <div class="post thread-start">
            {#if page === "general"}<div class="portrait">S</div>{:else}<img
                src="/bot.webp"
                alt=""
              />{/if}
            <div class="copy">
              {#if page === "general"}<strong>Sam Lee</strong>
                <time>10:14 AM</time>
                <div class="letter">
                  <p>
                    <b>
                      Know someone who could use Viktor? You get $100 if they
                      become a customer.
                    </b>
                  </p>
                  <p>
                    I’m thinking of the old teammate who still loses every
                    Friday to client reports. Viktor can write the first draft
                    for them. You don’t have to pitch anyone or sit on a call.
                  </p>
                  <p>
                    Connect LinkedIn and Viktor picks people you know, then
                    messages one a day at most, from your account. You’ll see
                    each message in your DMs <b>
                      15 minutes before it sends on its own
                    </b>. You can edit it, skip the person or pause.
                  </p>
                  <p>
                    If they write back, nothing goes out until you approve it.
                    If they want a call, I’ll take it. Sales can read a thread
                    once the first message is sent, unless you mark it private.
                  </p>
                </div>
                <div class="r actions">
                  <button
                    class="primary"
                    disabled={busy}
                    onclick={() => (connected ? show("dm") : run("connect"))}
                  >
                    {connected ? "My referrals" : "Connect & start intros"}
                  </button><button
                    class="outline"
                    onclick={() => (example = !example)}
                  >
                    {example ? "Hide example" : "See an example"}
                  </button>
                </div>
                {#if example}<div class="sample">
                    <small>Example · Only visible to you</small>
                    <div class="quoted">
                      {voices[employee].example}
                    </div>
                  </div>{/if}
              {:else}<strong>Viktor</strong> <span class="tag">APP</span>
                {#if note}<p role="status">{note}</p>{/if}
                {#if !connected}<p>
                    Connect your LinkedIn and I’ll look for people you know who
                    could use me. I message one a day at most, and you’ll see it
                    here <b>15 minutes before it sends on its own</b>.
                  </p>
                  <p>
                    You approve every reply. Sales can read a thread once the
                    first message is sent, unless you mark it private.
                  </p>
                  <button
                    class="primary"
                    disabled={busy}
                    onclick={() => run("connect")}
                  >
                    Connect & start intros
                  </button>
                {:else if current && !current.revision && !current.due && !current.awaitingPreview && !current.pending && !current.blocked}<p
                    role="status"
                  >
                    {data?.paused
                      ? "New intros are paused."
                      : current.drafting
                        ? `I checked ${contacts.length} connections and ruled out ${ruledOut}. Writing to ${current.profile.name} now.`
                        : `${current.profile.name} is next. You’ll see the draft here before it goes out.`}
                  </p>
                  {@render profileButton(current)}
                  {@render controls(current)}
                {:else if current && !current.blocked && (current.due || current.awaitingPreview)}<div
                    class="r dim account"
                  >
                    <Check />I checked {contacts.length} connections and ruled out
                    {ruledOut}.
                  </div>
                  <p>
                    {data?.paused
                      ? "New intros are paused."
                      : current.due
                        ? `I’ll send this ${format(current.due)} unless you skip or pause.`
                        : "You’ll have at least 15 minutes to make changes."}
                  </p>
                  <div class="r person">
                    {@render identity(current)}
                  </div>
                  <div class="dim">{current.reason}</div>
                  {#if editing && draftKey === key}
                    <textarea
                      class="draft-edit"
                      aria-label="Introduction"
                      maxlength="1000"
                      bind:value={draft}></textarea>
                    <div class="r actions">
                      <button
                        class="primary"
                        disabled={busy ||
                          data?.paused ||
                          !current.due ||
                          !draft.trim() ||
                          !validCalendar(draft, false)}
                        onclick={() => run("edit", current, draft)}
                      >
                        Save draft
                      </button><button onclick={() => (editing = false)}>
                        Cancel
                      </button><small>
                        {data?.paused
                          ? "Resume to save."
                          : !validCalendar(draft, false)
                            ? "Remove the calendar link from your intro."
                            : "The original stays scheduled until you save. Saving restarts the 15 minutes."}
                      </small>
                    </div>
                  {:else}<div class="quoted">{current.opener}</div>{/if}
                  {#if current.source !== "model" && !edited[current._id]}<div
                      class="dim"
                    >
                      From a template. Edit it so it sounds like you.
                    </div>{/if}
                  {@render controls(current)}
                {:else if current}{@render conversation(current)}{:else}<p>
                    That’s everyone I’d message for now.
                  </p>
                  <button class="outline" onclick={() => show("job")}>
                    See who I ruled out
                  </button>{/if}{/if}
            </div>
          </div>
          {#if page === "dm" && connected}{@render discussion()}{/if}
        </Slack>{/key}
    {:else}
      <nav class="rail">
        <img class="workspace-mark" src="/bot.webp" alt="Viktor" /><button
          class={{ current: page === "job" || page === "chat" }}
          onclick={() => show(connected ? "chat" : "general")}
        >
          <Briefcase />Jobs
        </button><button
          class={{ current: page === "activity" }}
          onclick={() => show(connected ? "activity" : "dm")}
        >
          <Inbox />Activity
        </button><button
          class={{ current: sales }}
          onclick={() => show("sales")}
        >
          <LayoutGrid />Spaces
        </button>{#if connected}<button
            onclick={async () => {
              await show("job");
              config = true;
            }}
          >
            <Plug />Integrations
          </button>{/if}{#if employee === "Nina"}<img
            src="/nina.webp"
            alt="Nina"
          />{:else}<span class="initial">{employee[0]}</span>{/if}
      </nav>
      <aside>
        {#if connected}<button class="ask-viktor" onclick={() => show("chat")}>
            <img src="/bot.webp" alt="" />Ask Viktor
          </button>{/if}
        <b class="label">
          {sales ? "Sales inbox" : "Jobs"}
        </b>{#if sales}{#each contacts as c}<button
              class={{ on: current === c }}
              onclick={() => (selected = c.profile.id)}
            >
              <span>
                {c.profile.name}<span class="address">
                  {c.profile.company} · {c.status}
                </span>
              </span>
            </button>{/each}{:else}<button
            class="on"
            onclick={() => show("job")}
          >
            <span class="tile"><Star /></span>Warm intros {#if contacts.some((c) => c.drafting || c.pending)}<LoaderCircle
                class="spinner"
              />{/if}
          </button><button onclick={() => show("activity")}>
            <Compass />Browse jobs
          </button>{/if}
      </aside>
      <main>
        <header class="r">
          {#if sales}<Inbox />Sales inbox{:else}<span class="tile">
              <Star />
            </span>Warm intros
            <button
              class={{ on: page === "chat" && !config }}
              onclick={() => show("chat", current?.profile.id)}
            >
              <MessageSquare />Chat
            </button><button
              class={{ on: page === "job" && !config }}
              onclick={() => show("job")}
            >
              <ListTree />Contents
            </button><button
              class="end"
              aria-label="LinkedIn settings"
              onclick={() => (config = !config)}
            >
              <Ellipsis />
            </button>{/if}
        </header>
        <section class="center">
          {#if sales}
            {#if contacts.length}<details>
                <summary>
                  {contacts.length} shared · {contacts.filter((c) => c.booked)
                    .length} booked · {contacts.filter((c) => c.won).length} won
                </summary>
                {#each outcomes as o}<div class="r line">
                    {o.label}<span class="end dim">
                      {o.sent} sent · {o.interested} interested · {o.booked} booked
                    </span>
                  </div>{/each}
                {#each employees as member}
                  {#if contacts.some((c) => c.profile.employee === member)}<div
                      class="r line"
                    >
                      {team[member]}<span class="end dim">
                        {contacts.filter((c) => c.profile.employee === member)
                          .length} shared · {contacts.filter(
                          (c) => c.profile.employee === member && c.booked,
                        ).length} booked · ${contacts.filter(
                          (c) => c.profile.employee === member && c.won,
                        ).length * 100} credit
                      </span>
                    </div>{/if}
                {/each}
              </details>{/if}
            <div class="tiny">
              {#each contacts as c}<button
                  class={{ on: current === c }}
                  onclick={() => (selected = c.profile.id)}
                >
                  {c.profile.name}
                </button>{/each}
            </div>
            {#if current}<div class="r person">
                {@render identity(current)}<small class="end subtle">
                  {current.reminder ? "Overdue · 4h" : current.status}
                </small>
              </div>
              {#each current.history as m}<div
                  class={m.incoming ? "bubble" : "mine"}
                >
                  {m.body}
                </div>{/each}{#if current.choices.length}<div class="answers">
                  <b>Suggested replies</b> · Awaiting {current.profile
                    .employee}’s approval{#each current.choices as t}<div
                      class="choice"
                    >
                      {t.replace(current.ending, "")}
                    </div>{/each}
                  {#if current.ending}<div class="dim">
                      Each ends with: {current.ending}
                    </div>{/if}
                </div>{/if}{:else}<p>
                Nothing here yet. A thread shows up once its first message is
                sent, unless the employee keeps it private.
              </p>{/if}
          {:else if config}<b>LinkedIn · Connected as {team[employee]}</b>
            <p>
              If you disconnect, queued intros stop and Sales can’t see your
              threads until you reconnect. Sent messages stay on LinkedIn.
            </p>
            <div class="r">
              <button class="on" onclick={() => run("disconnect")}>
                Disconnect
              </button><button onclick={() => (config = false)}>Cancel</button>
            </div>
          {:else if page === "chat"}
            <div class="joblog">
              <div class="date">
                {new Date(contacts[0]?._creationTime ?? clock).toLocaleString(
                  "en-US",
                  { weekday: "long", hour: "numeric", minute: "2-digit" },
                )}
              </div>
              <div class="post">
                <img src="/bot.webp" alt="" />
                <div class="copy">
                  <strong>Viktor</strong>
                  <div class="bubble">
                    Checking your LinkedIn connections.
                  </div>
                  <div class="bubble">
                    I checked {contacts.length} connections. {#if skipped.length}{exclusion(
                        skipped[0],
                      )}{/if}
                    {#if data?.paused}I’ve paused new intros.{:else if current?.choices.length}
                      {first(current)} replied. I’ve got three answers for you.{:else if current?.revision}
                      {outcome(current)}{:else if current}
                      I’d start with <b>{current.profile.name}</b> at {current
                        .profile.company}. {current.reason}{/if}
                  </div>
                  {#if current?.drafting}<small class="dim">
                      Working on {current.profile.name.split(" ")[0]}’s draft…
                    </small>{:else if current?.awaitingPreview && !data?.paused && !current.blocked}<div
                      class="bubble"
                    >
                      The draft’s ready. The 15 minutes start when you open it in Slack.
                    </div>{:else if current?.due}<div class="bubble">
                      <b>Draft for {current.profile.name.split(" ")[0]}</b>
                      <div class="quote">{current.opener}</div>
                      {#if !data?.paused}<small class="dim">
                          Sending {format(current.due)}
                        </small>{/if}
                    </div>{/if}
                  <div class="r actions">
                    {#if current}<button
                        class="outline"
                        onclick={() => show("dm", current?.profile.id)}
                      >
                        Open in Slack <ArrowRight />
                      </button>{/if}<button onclick={() => show("job")}>
                      View all {contacts.length} connections
                    </button>
                  </div>
                </div>
              </div>
              {@render discussion()}
            </div>
            {@render composerSlot()}
          {:else if page === "activity"}<b>Activity</b>
            {#each activity as a}<button
                class="r line"
                onclick={() => show("dm", a.id)}
              >
                {a.name} · {a.status}<ArrowRight />
              </button>{:else}<p>No intros going right now.</p>{/each}
          {:else}<div class="r">
              <b>My referrals</b>{#if contacts.some((c) => c.won)}<span>
                  ${contacts.filter((c) => c.won).length * 100} demo credit
                </span>{/if}<button
                class="end on"
                onclick={() => run(data?.paused ? "resume" : "pause")}
              >
                {data?.paused ? "Resume intros" : "Pause intros"}
              </button>
            </div>
            <div>
              {#each contacts as c}<div class="r line">
                  <div>
                    <b>{c.profile.name}</b><small>
                      {c.blocked
                        ? `${c.profile.role} at ${c.profile.company}`
                        : c.reason}
                    </small>
                  </div>
                  <span class="end dim">{c.status}</span>{#if c.opener}<button
                      class="on"
                      onclick={() => (details = details === c._id ? "" : c._id)}
                    >
                      {details === c._id ? "Hide" : "View"}
                    </button>{/if}
                </div>
                {#if details === c._id}<div class="quote">
                    {c.opener}
                    <div class="r actions">
                      {@render profileButton(c)}
                      {#if !c.blocked}<button
                          class="on"
                          onclick={() => show("dm", c.profile.id)}
                        >
                          Open DM
                        </button>{#if c.due}<button
                            onclick={() => run("skip", c)}
                          >
                            Skip
                          </button>{/if}{/if}
                    </div>
                  </div>{/if}{/each}
            </div>{/if}
        </section>
      </main>
    {/if}
  </div>
</div>

<style>
  #v .simulator,
  #v .notice {
    padding: 8px 12px;
    flex-wrap: wrap;
    background: #201f25;
  }
  #v .person {
    flex-wrap: wrap;
  }
  #v .simulator select {
    color-scheme: dark;
    color: white;
    background: #29292e;
    border: 1px solid #44444a;
    padding: 6px;
    border-radius: 6px;
    font: inherit;
    cursor: pointer;
  }
  #v .sl .person {
    justify-content: space-between;
  }
  #v .simulator input {
    background: #16151a;
    border: 1px solid #444;
    padding: 9px;
    font: inherit;
    flex: 1;
    min-width: 170px;
    color: white;
    border-radius: 7px;
  }
  #v .quoted {
    white-space: pre-wrap;
  }
  #v .frame {
    min-height: calc(100dvh - 50px);
  }
  #v .post {
    overflow-wrap: anywhere;
  }
  #v .post {
    padding-top: 15px;
  }
  #v .top {
    min-height: 50px;
  }
  #v .sl .copy {
    max-width: 730px;
  }
  #v .top small {
    color: #b8b8bf;
  }
  #v .post .copy strong {
    font-weight: 700;
  }
  #v .copy .decision {
    margin-top: 8px;
  }
  #v .decision.quiet {
    color: var(--dim);
    font-weight: 400;
  }
  #v button.line {
    justify-content: space-between;
  }
  #v .r.actions {
    flex-wrap: wrap;
  }
  #v .rail button {
    flex-direction: column;
  }
  #v .sl .choice {
    display: flex;
    justify-content: space-between;
    text-align: left;
  }
  #v .sl .choice b {
    white-space: nowrap;
    color: #1264a3;
    font-size: 13px;
  }
  #v .sl .primary {
    background: #007a5a;
    color: white;
  }
  #v .sl .reject {
    background: #c7164c;
    color: white;
  }
  #v .sl .outline {
    border: 1px solid #aaa;
  }
  #v .sl button:hover {
    filter: brightness(0.95);
  }
  #v .ask {
    flex: none;
    padding: 8px 12px;
  }
  #v .ask textarea {
    min-height: 36px;
    resize: none;
    background: transparent;
    border: none;
    outline: 0;
    padding: 6px 3px;
    color: inherit;
  }
  #v .ask:focus-within {
    border-color: #888;
  }
  #v .ask .foot {
    margin: 0;
  }
  #v .ask button:disabled {
    opacity: 0.45;
    cursor: default;
  }
  #v .ask .hint {
    font-style: italic;
    color: var(--dim);
    text-align: left;
  }
  #v .exchange {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 20px;
  }
  #v .joblog {
    flex: 1;
    overflow: auto;
    min-height: 0;
    padding: 6px 0 18px;
  }
  #v .joblog .post strong {
    font-size: 13px;
    font-weight: 500;
  }
  #v .joblog .post {
    padding-top: 4px;
  }
  #v .joblog .post img {
    border-radius: 50%;
  }
  #v .joblog .bubble {
    background: #202023;
  }
  #v .joblog .quote {
    margin: 6px 0;
  }
  #v .joblog .actions {
    margin-top: 10px;
  }
  #v .joblog .actions button {
    border: 1px solid #38383e;
  }
  #v .workspace-mark {
    width: 28px;
    height: 28px;
    margin-bottom: 12px;
  }
  #v .suggestion {
    align-self: flex-start;
    border: 1px solid var(--line);
    border-radius: 20px;
    font-size: 13px;
    padding: 5px 12px;
    color: var(--dim);
  }
  #v .frame:not(.sl) main {
    margin: 0;
    border-radius: 0;
    border: 0;
    height: calc(100dvh - 50px);
    overflow: auto;
  }
  #v .frame:not(.sl) .center:has(.joblog) {
    min-height: 0;
  }
  #v .sl textarea.draft-edit {
    border: 1px solid #999;
    border-radius: 6px;
    padding: 10px;
  }
  #v .sl .exchange .post {
    padding-block: 4px;
  }
  #v .sl .exchange {
    gap: 0;
  }
  #v .sl .exchange .quote {
    border-color: #ddd;
  }
  #v .ask-viktor {
    margin-bottom: 14px;
  }
  #v .ask-viktor img {
    border-radius: 50%;
  }
</style>
