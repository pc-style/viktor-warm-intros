<script lang="ts">
  import { onMount, tick } from "svelte";
  import {
    ArrowUp,
    MessageSquare,
    ListTree,
    SlidersHorizontal,
    Plug,
    LoaderCircle,
    ArrowRight,
    History,
    Ellipsis,
    Star,
    RotateCcw,
    Briefcase,
    Inbox,
    Bell,
    Check,
    Pause,
    Play,
  } from "@lucide/svelte";
  import Slack from "../lib/Slack.svelte";
  import Typing from "../lib/Typing.svelte";
  import Reveal, { arrived } from "../lib/Reveal.svelte";
  import { live, type View } from "../lib/live";
  import { predict, type Intent } from "../lib/optimistic";
  import Message, { avatar, text } from "../lib/Message.svelte";
  import Composer from "../lib/Composer.svelte";
  import { time as now } from "../lib/workspace";
  import type { FunctionReturnType } from "convex/server";
  import type { api } from "../../convex/_generated/api";
  import "./app.css";
  import { team, employees, type Employee } from "../../convex/team";
  import { voices } from "../../convex/voice";
  import { validCalendar } from "../../convex/conversation";
  import LinkedIn from "../lib/LinkedIn.svelte";
  import SalesInbox from "../lib/SalesInbox.svelte";
  import Why from "../lib/Why.svelte";
  let sandbox = import.meta.env.VITE_SANDBOX === "true",
    loaded = false;
  async function request(path: string, init?: RequestInit) {
    if (!sandbox) {
      const response = await fetch(path, init);
      // Convex is down. Go offline unless this tab has a hosted session to return to.
      sandbox ||=
        !loaded && response.status >= 500 && !sessionStorage.getItem("hosted");
      loaded ||= response.ok;
      if (!sandbox) return response;
    }
    return (await import("../lib/sandbox")).request(path, init);
  }
  // Bot checks, rate limits and outages answer with a message written for the visitor.
  async function refusal(response: Response): Promise<string> {
    return [403, 429, 503].includes(response.status)
      ? (await response.json()).message
      : "";
  }
  let guide = $state(true);
  let employee = $state<Employee>("Nina");
  let workspace = $state<ReturnType<typeof Slack>>();
  let trail = $state(["general"]),
    position = $state(0);
  type ContactRow = NonNullable<View>["contacts"][number];
  let profileId = $state(""),
    why = $state(false);
  // What the server last said, and the click it hasn't confirmed yet.
  let server = $state.raw<View>(null),
    intent = $state.raw<Intent | null>(null),
    offline = $state("");
  const data = $derived(intent ? predict(server, intent) : server);
  let page = $state("general"),
    selected = $state(""),
    busy = $state(true),
    problem = $state(""),
    refused = $state(""),
    example = $state(false),
    editing = $state(false),
    draft = $state(""),
    original = $state(""),
    draftKey = $state(""),
    sim = $state(false),
    reply = $state(""),
    config = $state(false),
    details = $state(""),
    hiding = $state("");
  const sales = $derived(page === "sales"),
    slack = $derived(
      !sales && page !== "job" && page !== "activity" && page !== "chat",
    ),
    connected = $derived(!!data?.connected);
  $effect(() => {
    if (connected && !sandbox) sessionStorage.setItem("hosted", "1");
  });
  const contacts = $derived(data?.contacts ?? []),
    viewing = $derived(contacts.find((c) => c._id === profileId)),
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
    id: string;
    question: string;
    focus: string;
    recent: string[];
    time: string;
    answer?: Answer;
    failed?: string;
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
  const asking = $derived(turns.some((turn) => !turn.answer && !turn.failed));
  const hint = $derived(
    current?.due
      ? "Make it shorter and less salesy"
      : "Who did you rule out and why?",
  );
  const needed = "Sam needs this thread for the call. Hide it anyway?";
  const active = $derived(contacts.filter((c) => !c.blocked && !c.revision));
  const skipped = $derived(contacts.filter((c) => c.blocked && !c.revision));
  let clock = $state(Date.now()),
    input = $state<HTMLTextAreaElement>();
  function insert(text: string) {
    question = (question + text).slice(0, 1200);
    input?.focus();
  }
  async function ask() {
    if (asking || !question.trim() || !connected || sales) return;
    const message = question.trim();
    question = "";
    chats[employee] = [
      ...turns.slice(-9),
      {
        id: `chat:${++asked}`,
        question: message,
        time: now(),
        focus: current?.profile.id ?? "",
        recent: turns
          .filter((t) => t.answer)
          .slice(-6)
          .flatMap((t) => [t.question.slice(0, 800), shown(t.answer!)]),
      },
    ];
    await respond(chats[employee].at(-1)!);
  }
  // How an earlier answer reads back to Viktor, who otherwise only sees its text.
  const shown = ({ intent, person, text }: Answer) =>
    (intent === "answer"
      ? text
      : `[${intent === "rewrite" ? "draft you proposed" : `button: ${intent}`}${person && ` for ${person}`}] ${text}`
    ).slice(0, 800);
  let asked = 0;
  async function respond(turn: Turn) {
    const owner = employee,
      before = contacts,
      { question: message, focus, recent } = turn;
    turn.failed = undefined;
    await tick();
    lastMessage?.scrollIntoView({ block: "nearest" });
    let limit = "";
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
      if (!response.ok) {
        limit = await refusal(response);
        throw Error();
      }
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
      arrived(turn.id);
    } catch (e) {
      turn.failed =
        limit ||
        (e instanceof DOMException && e.name === "TimeoutError"
          ? "That took too long, so I stopped. Your queue hasn’t changed."
          : "I couldn’t connect just now. Your queue hasn’t changed.");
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
  let undoId = $state("");
  // A skip made in the chat has its own Undo there.
  const undo = $derived(
    contacts.find(
      (c) =>
        c.profile.id === undoId &&
        c.blocked === "Skipped" &&
        !(
          turns.at(-1)?.answer?.intent === "skip" &&
          turns.at(-1)?.answer?.person === c.profile.name
        ),
    ),
  );
  let seq = 0,
    updates = 0,
    started = false,
    stop = () => {},
    resetId = $state(0);
  function receive(view: View) {
    for (const c of view?.contacts ?? [])
      if (
        c.source === "model" &&
        server?.contacts.some((p) => p._id === c._id && p.drafting)
      )
        arrived(`${c._id}:${c.revision}`);
    updates++;
    started ||= !!view?.connected || !!view?.contacts.length;
    server = view;
    problem = offline = "";
  }
  const lost = "Connection lost. Reconnecting…";
  // Undefined when the server can't answer. Only a limit is worth explaining.
  async function read(path: string): Promise<View | undefined> {
    const id = seq,
      response = await request(path).catch(() => undefined);
    if (response?.ok) return response.json();
    if (response?.status !== 429) return;
    const limit = await refusal(response).catch(() => "");
    if (seq === id) offline = limit || lost;
  }
  // Resolves with the first state, or once the server looks unreachable.
  async function load() {
    stop();
    const id = ++seq,
      path = `/demo?employee=${employee}` + (sales ? "&sales" : "");
    stop = () => void seq++;
    // Until someone connects, nothing changes without a click. Ask once, don't subscribe.
    if (!started) {
      const view = await read(path);
      if (seq !== id) return;
      if (view !== undefined) {
        receive(view);
        busy = !!intent;
        // Sales waits on everyone's intros, not only the selected employee's.
        if (!started && !sales) return;
      }
    }
    const watch = sandbox ? (await import("../lib/sandbox")).watch : live;
    if (seq !== id) return;
    return new Promise<void>((resolve) => {
      const settle = () => {
        busy = !!intent;
        resolve();
      };
      const close = watch(
        path,
        (view) => {
          if (seq !== id) return;
          receive(view);
          settle();
          if (!started && !sales) stop();
        },
        (up) => {
          if (seq !== id) return;
          offline = up ? "" : lost;
          if (up) return;
          settle();
          // A stream can't say why it was refused, so ask once. The answer can also
          // send a first visit offline.
          read(path).then(() => {
            if (seq === id && sandbox && watch === live) load();
          });
        },
      );
      stop = () => {
        close();
        resolve();
      };
    });
  }
  const connectLabel = $derived(
    intent?.op === "connect" ? "Connecting…" : "Connect & start intros",
  );
  let visible = $state(false);
  // Replies waiting on this employee, and the ones they've opened the DM to see.
  let seen = $state.raw<string[]>([]);
  const waiting = $derived(
      contacts
        .filter((c) => c.choices.length && c.profile.employee === employee)
        .map((c) => `${c._id}:${c.revision}`),
    ),
    reading = $derived(page === "dm" && visible),
    unread = $derived(
      reading ? 0 : waiting.filter((reply) => !seen.includes(reply)).length,
    );
  $effect(() => {
    if (reading) seen = waiting;
  });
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
      problem ||
      refused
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
    // A hidden tab holds no connection. It catches up when you come back.
    const visibility = () => {
      visible = !document.hidden;
      if (!visible) stop();
      else if (busy || offline || started || sales) load();
    };
    visibility();
    document.addEventListener("visibilitychange", visibility);
    const timer = setInterval(() => (clock = Date.now()), 1200);
    return () => {
      stop();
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
    server = null;
    page = "general";
    selected = reply = draft = draftKey = details = undoId = "";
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
    problem = refused = undoId = "";
    details = hiding = "";
    if (change) {
      server = null;
      busy = true;
      await load();
    }
  }
  async function run(op: string, c = current, text?: string) {
    if (busy) return;
    busy = true;
    problem = refused = "";
    const seen = updates,
      path = `/demo?employee=${employee}` + (sales ? "&sales" : ""),
      leaving = op === "skip" || op === "customer";
    intent = { op, person: c?.profile.id, revision: c?.revision, text };
    if (leaving) selected = "";
    if (op === "skip") undoId = c!.profile.id;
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
        // Kept apart from problem, which the next update clears.
        refused = await refusal(res);
        if (!refused)
          problem =
            res.status === 409
              ? "That conversation changed. Check the latest message."
              : "Couldn’t save. Check the latest status.";
        return;
      }
      let state: View | undefined = await res.json(),
        at = seen;
      // An update that arrived meanwhile may be older or newer than this response.
      // A fresh read can't be older than the command.
      for (let i = 0; i < 3 && state !== undefined && updates !== at; i++) {
        at = updates;
        state = await read(path);
      }
      if (state !== undefined && updates === at) receive(state);
      // Couldn't tell which is newer. Subscribing again starts from the latest.
      else await load();
      if (!["previewed", "skip"].includes(op)) undoId = "";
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
          sessionStorage.removeItem("hosted");
          resetId++;
          employee = "Nina";
          server = null;
          started = false;
          stop();
        }
        page = "general";
        example = false;
        selected = "";
        reply = "";
      } else if (["connect", "skip", "unskip", "customer"].includes(op)) {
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
      if (op === "connect") load();
    } catch {
      problem = "Connection interrupted. Check the thread before retrying.";
    } finally {
      intent = null;
      busy = false;
      const failed = !!(problem || refused);
      if (failed && leaving) selected = c?.profile.id ?? "";
      // Nobody clicked this one, so try again instead of leaving the intro unscheduled.
      if (failed && op === "previewed")
        setTimeout(() => (problem = refused = ""), 10000);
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
  /** When Viktor picked up this queue. */
  const cardTime = $derived(
    contacts.length
      ? new Date(contacts[0]._creationTime).toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
        })
      : "10:15 AM",
  );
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
  <title>{unread ? `(${unread}) ` : ""}Warm intros · Viktor</title><link rel="icon" href="/bot.webp" />
</svelte:head>
{#snippet composerSlot()}
  {#if !question && !asking}<button
      class="suggestion"
      onclick={() => insert(hint)}
    >
      {hint}
    </button>{/if}
  {#if slack}<Composer
      bind:input
      bind:value={question}
      label="Message Viktor"
      sendLabel="Send to Viktor"
      maxlength={1200}
      disabled={asking}
      send={ask}
    />{:else}<form
    class="composer ask"
    onsubmit={(e) => {
      e.preventDefault();
      ask();
    }}
  >
    <textarea
      bind:this={input}
      aria-label="Message Viktor"
      placeholder={asking ? "Viktor is working…" : "Add to what I’m doing"}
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
      <button
        class="end primary"
        disabled={!question.trim() || asking}
        aria-label="Send to Viktor"
      >
        <ArrowUp />
      </button>
    </div>
  </form>{/if}
{/snippet}
{#snippet discussion()}
  {#each discussionRows as { turn, a, target }, i}
    <div class="exchange">
      {#snippet answer()}
          <div class={{ bubble: !slack }} aria-live="polite">
            {#if turn.failed}{turn.failed}
              {#if i === turns.length - 1}<div class="r actions">
                  <button class="outline" onclick={() => respond(turn)}>
                    <RotateCcw />Try again
                  </button>
                </div>{/if}
            {:else if !a}<Typing name="Viktor" late="Still working on it…" />
            {:else if a.intent === "answer"}<Reveal
                id={turn.id}
                text={a.text}
              />
            {:else if a.intent === "pause"}{data?.paused
                ? "New intros are paused."
                : "Pause new intros? You can still answer existing threads."}
            {:else if a.intent === "resume"}{data?.paused
                ? "Start new intros again? You’ll get a fresh 15 minutes on the next one."
                : "New intros are running."}
            {:else if !target}Which person did you mean?
            {:else if a.intent === "rewrite"}<div>
                {a.note || `For ${target.profile.name}, I’d try:`}
              </div>
              <div class="quote"><Reveal id={turn.id} text={a.text} /></div>
            {:else if a.intent === "private"}{target.private
                ? `${a.person} is hidden from Sales.`
                : target.booked
                  ? `${a.person} has a call booked with Sam, so I can’t hide the thread from him.`
                  : target.linkSent && !target.blocked
                    ? needed
                    : `Keep ${a.person} out of the Sales inbox?`}
            {:else if a.intent === "share"}{target.private
                ? `Let Sales see ${a.person}’s thread?`
                : `${a.person}’s thread is shared with Sales.`}
            {:else if a.intent === "unskip" && target.blocked === "Skipped"}Put {a.person}
              back in your queue?
            {:else if a.intent === "unskip" && !target.blocked}{a.person} is back in
              your queue.
            {:else if a.intent === "skip" && target.blocked === "Skipped"}Okay, I
              won’t message {target.profile.name.split(" ")[0]}.
            {:else if a.intent === "skip"}Leave {a.person} out? I’ll wait for you
              to confirm.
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
                {:else if a.intent === "resume" && data?.paused}<button
                    class="outline"
                    onclick={() => run("resume")}
                  >
                    Resume intros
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
                        ? "Original still scheduled until you save."
                        : "Approval required."}
                    </small>
                  {:else if a.intent === "private" && !target.private && !target.booked}<button
                      class="outline"
                      onclick={() => run("private", target)}
                    >
                      Keep private
                    </button>
                  {:else if a.intent === "share" && target.private}<button
                      class="outline"
                      onclick={() => run("share", target)}
                    >
                      Share with Sales
                    </button>
                  {:else if a.intent === "skip" && !target.blocked && !target.revision && !target.pending}<button
                      class="outline"
                      onclick={() => run("skip", target)}
                    >
                      Skip {a.person}
                    </button>
                  {:else if a.intent.endsWith("skip") && target.blocked === "Skipped"}<button
                      class="outline"
                      onclick={() => run("unskip", target)}
                    >
                      {a.intent === "skip" ? "Undo" : "Undo skip"}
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
      {/snippet}
      {#if slack}
        <Message
          id="{employee}-ask-{turn.time}-{turn.question}"
          from={employee}
          time={turn.time}
          threaded={false}
        >
          {@render text(turn.question)}
        </Message>
        <Message
          id="{employee}-answer-{turn.time}-{turn.question}"
          from="dm"
          time={turn.time}
          threaded={false}
        >
          {@render answer()}
        </Message>
      {:else}
        <div class="mine">{turn.question}</div>
        <div class="post">
          <img src="/bot.webp" alt="" />
          <div class="copy">
            <strong>Viktor</strong>
            {@render answer()}
          </div>
        </div>
      {/if}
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
{#snippet whyButton(label = "Why these people?")}
  <button class="why" aria-haspopup="dialog" onclick={() => (why = true)}>
    {label}
  </button>
{/snippet}
{#snippet identity(c: ContactRow)}
  <span>
    <b>{c.profile.name}</b> · {c.profile.role} at {c.profile.company}
  </span>
  {@render profileButton(c)}
{/snippet}
{#snippet privacy(c: ContactRow)}
  <!-- Sam works from the thread once a call is booked. -->
  {#if c.private || !c.booked}<button
      class="outline"
      onclick={() => {
        if (c.private) run("share", c);
        else if (c.linkSent && !c.blocked) hiding = c._id;
        else run("private", c);
      }}
    >
      {c.private ? "Share with Sales" : "Keep private"}
    </button>{/if}
{/snippet}
{#snippet hide(c: ContactRow)}
  <div class="r actions" role="group" aria-labelledby="hiding">
    <span id="hiding">{needed}</span>
    <button
      class="outline"
      onclick={() => {
        hiding = "";
        run("private", c);
      }}
    >
      Hide from Sales
    </button>
    <button {@attach (cancel) => cancel.focus()} onclick={() => (hiding = "")}>
      Cancel
    </button>
  </div>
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
      {#if data?.paused}<Play />Resume{:else}<Pause />Pause outreach{/if}
    </button>
    {@render privacy(c)}
    <button class="outline" onclick={() => show("job")}>My referrals</button>
  </div>
{/snippet}
{#snippet writing()}
  <Typing
    name="Viktor"
    late="Taking longer than usual. After 30 seconds I’ll use a template."
  />
{/snippet}
{#snippet redraft(c: ContactRow)}
  <!-- A notice means the AI budget is spent, so trying again can't help. -->
  {#if c.source === "template" && !c.notice}<button
      class="outline retry"
      onclick={() => run("redraft", c)}
    >
      <RotateCcw />Try AI again
    </button>{/if}
{/snippet}
{#snippet conversation(c: ContactRow)}
  <div class="r person">
    {@render identity(c)}
    {@render whyButton()}
  </div>
  {#each c.history as m}<div class="quoted">
      <b>{m.incoming ? c.profile.name : c.profile.employee}</b>
      <div>{m.body}</div>
    </div>{/each}
  {#if c.outgoing}<div class="quoted">
      <b>{c.profile.employee}</b>
      <div>{c.outgoing}</div>
    </div>{/if}
  {#if c.pending === "dispatching"}<div class="dim" role="status">Sending…</div>
  {:else if c.pending}<b>Checking delivery</b> · The message may already have
    arrived.
    <div class="r actions">
      <button class="outline" onclick={() => run("check", c)}>
        Check receipt
      </button>
      <button class="outline" onclick={() => run("stop", c)}>
        Stop outreach to {c.profile.name.split(" ")[0]}
      </button>
    </div>
  {:else if c.drafting}{@render writing()}
  {:else if c.choices.length}
    <div class="approval">
      <div class="r dim">
        <History />
        {c.ranked
          ? "AI-ranked replies"
          : c.source === "model"
            ? "AI draft"
            : "Template"} · {c.reminder
          ? "Still waiting on you after 4 hours"
          : "Waiting for approval"}
        {#if !editing}{@render redraft(c)}{/if}
      </div>
      {#if c.notice}<div class="dim">{c.notice}</div>{/if}
      <b>Reply to {c.profile.name}</b> · {team[employee]}’s LinkedIn
      {#if editing && draftKey === key}<textarea
          class="draft-edit"
          aria-label="Reply"
          maxlength="1000"
          bind:value={draft}></textarea>{:else}<div class="draft">
          <Reveal id={key} text={proposed} />
        </div>{/if}
      {#if !validCalendar(proposed, !!c.ending)}<p role="alert">
          {c.ending
            ? "Use Sam’s original booking link once."
            : "Remove the calendar link until they ask to meet or request it again."}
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
  {:else if c.typing && !c.booked}<Typing name={c.profile.name.split(" ")[0]} />
  {:else}<div class="decision">
      {c.won
        ? `${c.profile.company} became a customer. Your referral earned $100 in demo credit.`
        : c.booked
          ? "Booked with Sam. He’ll take it from here."
          : c.status}{c.status === "Link sent"
        ? " · Waiting for a booking with Sam"
        : ""}
    </div>
    {#if c.rejected}<button class="outline" onclick={() => run("restore", c)}>
        Review again
      </button>{/if}{/if}
  {#if c.blocked}{#if c.revision}{@render privacy(c)}{/if}
  {:else if hiding === c._id && !c.private && !c.booked}{@render hide(c)}
  {:else}{@render controls(c)}{/if}
{/snippet}
{#if viewing}
  <LinkedIn
    contact={viewing}
    {contacts}
    viewer={sales ? "Sam Lee" : team[employee]}
    open={(id) => (profileId = id)}
    discuss={() => show(page === "chat" ? "chat" : "dm", viewing.profile.id)}
    close={() => (profileId = "")}
  />
{/if}
{#if why}<Why {contacts} close={() => (why = false)} />{/if}
<div id="v">
  <div class="sr-only" role="status">
    {unread ? `Viktor: ${unread} unread` : ""}
  </div>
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
      {:else if current.revision === 1 && !current.typing && current.profile.id !== "ben"}<button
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
        {:else if current?.booked}{current.private ? "Booked. This thread is private, so Sales can’t see it." : "Booked. Viktor told #sales. Open Sales inbox to see what Sam gets."}
        {:else if current?.linkSent}Use <b>Jump to booking</b> to see the handoff to Sam.
        {:else if current?.choices.length}Pick or edit a reply. Only you can send it.
        {:else if current?.revision === 1 && !current.typing}Use <b>Jump to reply</b> or try your own response in Demo controls.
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
  {#if offline}<div class="notice" role="alert">{offline}</div>{/if}
  {#if refused || problem}<div class="notice" role="alert">
      {refused || problem}
    </div>{/if}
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
          bookings={data?.bookings ?? []}
          {composerSlot}
          paused={!!data?.paused}
          waiting={unread}
        >
          <Message
            id={page === "general" ? "launch" : "viktor"}
            from={page === "general" ? "Sam" : "dm"}
            time={page === "general" ? "10:14 AM" : cardTime}
            reactions={page === "general"
              ? { "🙌": ["Leo", "Alex"], "💸": ["Leo"] }
              : {}}
            threaded={page === "general"}
            class="thread-start"
          >
              {#if page === "general"}
                <div class="letter">
                  <p>
                    <b>
                      Earn $100 for every customer you introduce to Viktor.
                    </b>
                  </p>
                  <p>
                    Think of a former teammate who spends Fridays writing client
                    reports or sorting interview notes. Viktor can take that job
                    off their plate. You don’t have to write a pitch or take a
                    sales call.
                  </p>
                  <p>
                    Connect LinkedIn and Viktor will send up to one personal
                    intro a day from your account. You’ll see each draft in a
                    private DM <b>
                      15 minutes before it sends automatically
                    </b>. Skip anyone or pause anytime.
                  </p>
                  <p>
                    You approve every reply. Sales sees sent referral threads
                    unless you mark them private.
                  </p>
                </div>
                <div class="r actions">
                  <button
                    class="primary"
                    disabled={busy}
                    onclick={() => (connected ? show("dm") : run("connect"))}
                  >
                    {connected ? "My referrals" : connectLabel}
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
              {:else}
                {#if undo}<div class="r">
                    <span role="status">
                      Okay, I won’t message {undo.profile.name.split(" ")[0]}.
                    </span><button
                      class="outline"
                      disabled={busy}
                      onclick={() => run("unskip", undo)}
                    >
                      Undo
                    </button>
                  </div>{/if}
                {#if !connected}<p>
                    I’ll send up to one intro a day from your LinkedIn. You’ll
                    have <b>15 minutes to skip or pause</b> before I send it automatically.
                  </p>
                  <p>
                    You approve every reply. Sales sees sent referral threads
                    unless you mark them private.
                  </p>
                  <button
                    class="primary"
                    disabled={busy}
                    onclick={() => run("connect")}
                  >
                    {connectLabel}
                  </button>
                {:else if current && !current.revision && !current.due && !current.awaitingPreview && !current.pending && !current.blocked}<p
                    role="status"
                  >
                    {data?.paused
                      ? "New introductions are paused."
                      : current.drafting
                        ? `On it. I checked ${contacts.length} connections and ruled out ${skipped.length}. I’m drafting a note to ${current.profile.name}.`
                        : `${current.profile.name} is next in line. I’ll show you the draft before it goes out.`}
                  </p>
                  {#if current.drafting && !data?.paused}{@render writing()}{/if}
                  <div class="r">
                    {@render profileButton(current)}
                    {@render whyButton()}
                  </div>
                  {@render controls(current)}
                {:else if current && !current.blocked && (current.due || current.awaitingPreview)}<div
                    class="r decision account"
                  >
                    <Check />{contacts.length} checked · {active.length} queued ·
                    {skipped.length} ruled out
                    {@render whyButton()}
                  </div>
                  <p>
                    {data?.paused
                      ? "New introductions are paused."
                      : current.due
                        ? `I’ll send this ${format(current.due)} unless you skip or pause.`
                        : "You’ll have at least 15 minutes to make changes."}
                  </p>
                  <div class="r person">
                    {@render identity(current)}
                  </div>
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
                  {:else}<div class="quoted">
                      <Reveal id={key} text={current.opener} />
                    </div>{/if}
                  <div class="dim reason">{current.reason}</div>
                  {#if current.source !== "model" && current.source !== "employee"}<div
                      class="r dim"
                    >
                      Template · {current.notice ?? "AI unavailable"}
                      {#if !editing && !data?.paused}{@render redraft(
                          current,
                        )}{/if}
                    </div>{/if}
                  {@render controls(current)}
                {:else if current}{@render conversation(current)}{:else}<p>
                    No intros are scheduled.
                  </p>
                  {@render whyButton("See why")}{/if}{/if}
          </Message>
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
          <Bell />Activity
        </button><button
          class={{ current: sales }}
          onclick={() => show("sales")}
        >
          <Inbox />Sales
        </button>{#if connected}<button
            onclick={async () => {
              await show("job");
              config = true;
            }}
          >
            <Plug />Integrations
          </button>{/if}{@render avatar(sales ? "Sam" : employee)}
      </nav>
      {#if sales}<SalesInbox
          leads={contacts}
          bind:selected
          loading={busy && !data}
          {busy}
          {run}
          openProfile={(c) => (profileId = c._id)}
        />{:else}<aside>
        {#if connected}<button class="ask-viktor" onclick={() => show("chat")}>
            <img src="/bot.webp" alt="" />Ask Viktor
          </button>{/if}
        <b class="label">Jobs</b><button
            class="on"
            onclick={() => show("job")}
          >
            <span class="tile"><Star /></span>Warm intros {#if contacts.some((c) => c.drafting || c.pending)}<LoaderCircle
                class="spinner"
              />{/if}
          </button>
      </aside>
      <main>
        <header class="r">
          <span class="tile">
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
            </button>
        </header>
        <section class="center">
          {#if config}<b>LinkedIn · {team[employee]}</b>
            <p>
              Disconnecting stops queued intros and hides your threads from
              Sales until you reconnect. Sent messages stay on LinkedIn.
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
                    On it: checking your LinkedIn connections for warm intros.
                  </div>
                  <div class="bubble">
                    I checked {contacts.length} connections. {#if skipped.length}{skipped[0].why
                        .excluded}, so I left {skipped[0].profile.name.split(
                        " ",
                      )[0]} out.{/if}
                    {#if data?.paused}I’ve paused new intros.{:else if current?.choices.length}
                      {current.profile.name} replied. I’ve drafted three options for
                      you.{:else if current?.booked}
                      {current.profile.name} booked with Sam.{:else if current?.revision}
                      {current.profile.name}: {current.status}.{:else if current}
                      I’d start with <b>{current.profile.name}</b> at {current
                        .profile.company}. {current.reason}{/if}
                  </div>
                  {#if current?.drafting}<div class="bubble">
                      {@render writing()}
                    </div>{:else if current?.awaitingPreview && !data?.paused && !current.blocked}<div
                      class="bubble"
                    >
                      Your draft is ready. Open it in Slack to start the
                      15-minute window.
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
              </button>{:else}<p>No active introductions.</p>{/each}
          {:else}<div class="r">
              <b>My referrals</b>{#if contacts.some((c) => c.won)}<span>
                  ${contacts.filter((c) => c.won).length * 100} demo credit
                </span>{/if}<button
                class="end on"
                onclick={() => run(data?.paused ? "resume" : "pause")}
              >
                {data?.paused ? "Resume outreach" : "Pause outreach"}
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
                  <span class="end dim">{c.status}</span
                  >{#if c.blocked === "Skipped"}<button
                      class="on"
                      onclick={() => run("unskip", c)}
                    >
                      Undo
                    </button>{/if}{#if c.opener || !c.blocked}<button
                      class="on"
                      onclick={() => (details = details === c._id ? "" : c._id)}
                    >
                      {details === c._id ? "Hide" : "View"}
                    </button>{:else}{@render profileButton(c)}{/if}
                </div>
                {#if details === c._id}<div class="quote">
                    {c.opener ||
                      (c.drafting
                        ? "I’m writing this one now."
                        : "I’ll write this one when they’re next.")}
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
      </main>{/if}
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
  #v .sl .person > span {
    margin-right: auto;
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
  #v .account {
    flex-wrap: wrap;
  }
  #v .reason {
    text-wrap: pretty;
  }
  #v .sl .why {
    color: #1264a3;
    padding-inline: 0;
  }
  #v .sl .r .why {
    margin-left: 6px;
  }
  #v .frame:not(.sl) {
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
  #v .top small {
    color: #b8b8bf;
  }
  #v .post .copy strong {
    font-weight: 700;
  }
  #v .sl .decision {
    margin-top: 8px;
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
  #v .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  #v .retry {
    min-height: 26px;
    padding: 2px 8px;
    font-size: 13px;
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
  #v .sl .exchange {
    gap: 0;
    margin-top: 0;
  }
  #v .sl :global(.thread-start .copy) {
    max-width: 760px;
  }
  #v .sl p {
    margin: 0 0 8px;
  }
  #v .sl .suggestion {
    margin: 0 20px 8px;
    padding: 0 12px;
    border-radius: 14px;
    border-color: #1d1c1d4d;
    color: var(--ink);
    font-weight: 400;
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
