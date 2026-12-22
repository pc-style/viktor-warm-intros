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
    Briefcase,
    Inbox,
    Bell,
    Pause,
    Play,
    RotateCcw,
  } from "@lucide/svelte";
  import { focusContent, keepFocus } from "../lib/focus";
  import Slack from "../lib/Slack.svelte";
  import Typing from "../lib/Typing.svelte";
  import Reveal, { arrived } from "../lib/Reveal.svelte";
  import { live, type View } from "../lib/live";
  import { predict, type Intent } from "../lib/optimistic";
  import Message, { avatar, text } from "../lib/Message.svelte";
  import Composer from "../lib/Composer.svelte";
  import DemoClock from "../lib/DemoClock.svelte";
  import { launched } from "../lib/workspace";
  import { countdown, dayLabel, demo, stamp } from "../lib/time.svelte";
  import {
    first,
    viktorMessages,
    type Contact as ContactRow,
    type Message as Event,
  } from "../lib/dm";
  import { clockTime, storyStart, weekday } from "../../convex/time";
  import type { FunctionReturnType } from "convex/server";
  import type { api } from "../../convex/_generated/api";
  import "./app.css";
  import { team, employees, type Employee } from "../../convex/team";
  import { voices } from "../../convex/voice";
  import { validCalendar } from "../../convex/conversation";
  import { request as sandboxRequest } from "../lib/lazy-sandbox";
  import Guide from "../lib/Guide.svelte";
  import Consent from "../lib/Consent.svelte";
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
    return sandboxRequest(path, init);
  }
  // Bot checks, rate limits and outages answer with a message written for the visitor.
  async function refusal(response: Response): Promise<string> {
    return [403, 429, 503].includes(response.status)
      ? (await response.json()).message
      : "";
  }
  let employee = $state<Employee>("Nina");
  let workspace = $state<ReturnType<typeof Slack>>();
  let trail = $state(["general"]),
    position = $state(0);
  let profileId = $state(""),
    consenting = $state(false),
    why = $state(false);
  const loadLinkedIn = () => import("../lib/LinkedIn.svelte");
  let LinkedIn =
    $state.raw<Awaited<ReturnType<typeof loadLinkedIn>>["default"]>();
  async function openProfile(id: string) {
    refused = "";
    try {
      LinkedIn ??= (await loadLinkedIn()).default;
      profileId = id;
    } catch {
      refused = "Couldn’t open the profile. Try again.";
    }
  }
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
    behind = $state(false),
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
  const lastAt = (c: ContactRow) => c.history.at(-1)?.at ?? 0;
  const contacts = $derived(data?.contacts ?? []),
    viewing = $derived(contacts.find((c) => c._id === profileId)),
    next = $derived(contacts.find((c) => c.due)),
    current = $derived(
      contacts.find((c) => c.profile.id === selected) ??
        contacts.find(
          (c) => c.pending || c.choices.length || (c.drafting && c.revision),
        ) ??
        next ??
        contacts.find((c) => !c.blocked && (c.awaitingPreview || c.drafting)) ??
        // Nothing to decide: stay on the thread that moved last.
        contacts
          .filter((c) => c.revision)
          .sort((a, b) => lastAt(b) - lastAt(a))[0] ??
        contacts.find((c) => !c.blocked),
    );
  const key = $derived(`${current?._id}:${current?.revision}`);
  type Answer = FunctionReturnType<typeof api.drafting.ask>;
  type Turn = {
    id: string;
    question: string;
    focus: string;
    recent: string[];
    at: number;
    answered?: number;
    answer?: Answer;
    failed?: string;
    original?: string;
    revision?: number;
  };
  let chats = $state<Record<string, Turn[]>>({}),
    question = $state(""),
    controlsOpen = $state(false);
  const turns = $derived(chats[employee] ?? []);
  const asking = $derived(turns.some((turn) => !turn.answer && !turn.failed));
  const hint = $derived(
    current?.due ? "Make it shorter" : "Who did you rule out?",
  );
  const needed = "Sam needs this thread for the call. Hide it anyway?";
  // People Viktor left out himself, before he offered anyone.
  const ruledOut = $derived(
    contacts.filter(
      (c) =>
        c.blocked && c.blocked !== "Skipped" && !c.revision && !c.offered,
    ),
  );
  let input = $state<HTMLTextAreaElement>();
  const timeline = $derived(data?.timeline ?? null),
    coming = $derived(timeline?.next),
    feed = $derived(timeline?.posts ?? []),
    since = $derived(timeline?.started ?? storyStart);
  $effect.pre(() => {
    if (timeline) demo.sync(timeline);
  });
  // Real seconds before an answer is due, so the wait looks the same at any speed.
  const typing = (c: ContactRow) =>
    !c.booked &&
    (c.typing ||
      (coming?.kind === "reply" &&
        coming.person === c.profile.id &&
        coming.at - demo.now < 5000 * timeline!.clock.speed));
  const events = $derived(
    viktorMessages(
      contacts,
      feed.filter((p) => p.room === "dm"),
    ),
  );
  const messages = $derived.by(() => {
    const out = ruledOut[0];
    const list: Event[] = [
      {
        id: "hello",
        at: since,
        text: `On it. I checked ${contacts.length} connections and ruled out ${ruledOut.length}.${slack || !out ? "" : ` ${out.why.excluded}, so I left ${first(out)} out.`}`,
      },
      ...events,
    ];
    const mention = (contact: ContactRow | undefined, text: string) => {
      if (!contact || !list.some((m) => m.contact === contact))
        list.push({
          id: contact ? "note:" + contact._id : "note",
          at: Math.max(list.at(-1)!.at, turns.at(-1)?.at ?? 0),
          text,
          contact,
        });
    };
    // Someone Viktor hasn't brought up yet, because he's still drafting or it isn't their day.
    if (undo) mention(undo, `Okay, I won’t message ${first(undo)}.`);
    if (!current) mention(undefined, "That’s everyone I’d message for now.");
    else
      mention(
        current,
        current.blocked
          ? stopped(current)
          : data?.paused
            ? "New intros are paused."
            : current.drafting
              ? `Writing to ${current.profile.name} now.`
              : `${current.profile.name} is next. You’ll see the draft here at 9:00 AM next workday.`,
      );
    return list;
  });
  // Only the newest message about someone has their buttons.
  const newest = $derived(new Map(messages.map((m) => [m.contact, m.id])));
  type Row = { id: string; at: number; text: string; from: Employee | "dm" } & (
    | { event: Event; turn?: undefined }
    | { turn: Turn; event?: undefined }
  );
  const log = $derived.by(() => {
    const rows: Row[] = messages.map((event) => {
      const { id, at, text } = event;
      return { id, at, text, from: "dm", event };
    });
    for (const turn of turns)
      rows.push(
        {
          id: turn.id,
          at: turn.at,
          text: turn.question,
          from: employee,
          turn,
        },
        {
          id: turn.id + ":answer",
          // Until it's answered, Viktor's typing stays below whatever he posts meanwhile.
          at: turn.answered ?? Math.max(turn.at, messages.at(-1)!.at),
          text: turn.answer?.text ?? "",
          from: "dm",
          turn,
        },
      );
    return rows.sort((a, b) => a.at - b.at);
  });
  const rows = () => [
    ...document.querySelectorAll(":is(.log, .joblog) :is(.post, .mine)"),
  ];
  function follow() {
    const last = rows().at(-1);
    // On a phone a reply and its drafts can be taller than the screen. Start at the top.
    const tall =
      !!last && last.clientHeight > last.parentElement!.clientHeight - 40;
    last?.scrollIntoView({ block: tall ? "start" : "nearest" });
  }
  function insert(text: string) {
    question = (question + text).slice(0, 1200);
    input?.focus();
  }
  // Why nothing more goes out to someone.
  function stopped(c: ContactRow) {
    const name = first(c);
    if (c.rejected)
      return `Okay, I won’t send ${name} any of those replies.`;
    switch (c.status) {
      case "Skipped":
        return `Okay, I won’t message ${name}.`;
      case "Opted out":
        return `${name} asked us to stop, so I won’t message them again.`;
      case "Not interested":
        return `${name} passed. I won’t follow up.`;
      case "Outreach stopped":
        return `Stopped. I won’t message ${name} again.`;
      case "Existing customer":
        return `${c.profile.company} is already a customer, so I dropped ${name}.`;
      default:
        return `${name}: ${c.status}.`;
    }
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
        // A clock that runs behind must not file this above Viktor's last message.
        at: Math.max(demo.now, log.at(-1)!.at),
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
    turn.failed = turn.answered = undefined;
    await tick();
    follow();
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
    turn.answered = Math.max(demo.now, turn.at, messages.at(-1)!.at);
    await tick();
    if (owner === employee) follow();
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
    saved = $state(false),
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
    behind = false;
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
  // Resolves with the first state, or once the server looks unreachable. Pass joined right
  // after connecting: the new stream can open on the view from just before it.
  async function load(joined = false) {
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
          if (seq !== id || (joined && !view?.connected)) return;
          joined = false;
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
    // Viktor Job shows the same messages as his DM.
    reading = $derived((page === "dm" || page === "chat") && visible),
    unread = $derived(
      reading ? 0 : waiting.filter((reply) => !seen.includes(reply)).length,
    );
  $effect(() => {
    if (reading) seen = waiting;
  });
  const dmState = $derived(`${key}:${current?.status}:${events.length}`);
  let rendered = 0;
  $effect(() => {
    const state = dmState,
      place = page,
      fresh = events.length !== rendered,
      open = place === "dm" || place === "chat";
    rendered = open ? events.length : 0;
    if (!open) return;
    tick().then(() => {
      if (page !== place || state !== dmState || editing) return;
      const live = rows().find((row) => row.querySelector(".live"));
      if (live && !fresh) live.scrollIntoView({ block: "nearest" });
      else follow();
    });
  });
  $effect(() => {
    const c = current;
    if (
      page !== "dm" ||
      consenting ||
      !visible ||
      busy ||
      data?.paused ||
      !c?.awaitingPreview ||
      c.blocked ||
      c.drafting ||
      c.pending ||
      c.revision ||
      problem ||
      refused ||
      behind
    )
      return;
    const frame = requestAnimationFrame(() => {
      if (!document.hidden) run("previewed", c, c.opener);
    });
    return () => cancelAnimationFrame(frame);
  });
  onMount(keepFocus);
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
    return () => {
      stop();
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
    saved = false;
    sim = editing = config = example = false;
    await load();
    if (connected) show("dm");
  }
  async function show(p: string, id = "", move = 0) {
    const change = (p === "sales") !== sales;
    // The page confirms a preview on its own, which mustn't swallow a click. Sales has its own
    // view, so going there still waits.
    if (busy && (change || intent?.op !== "previewed")) return;
    if (move) position += move;
    else if (
      !["sales", "job", "activity", "chat"].includes(p) &&
      trail[position] !== p
    ) {
      trail.splice(++position, trail.length, p);
    }
    workspace?.closePanel();
    reply = "";
    selected =
      id ||
      (!change && ["dm", "chat", "job", "activity"].includes(p)
        ? (current?.profile.id ?? "")
        : "");
    page = p;
    config = sim = editing = false;
    problem = refused = undoId = "";
    saved = false;
    details = hiding = "";
    if (change) {
      server = null;
      busy = true;
      await load();
    }
  }
  const unopened = (c?: ContactRow) =>
    !!server?.contacts.some((x) => x._id === c?._id && x.awaitingPreview);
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
        // An older update can ask for the same preview twice. Nobody clicked, so just wait
        // for the next update.
        behind = op === "previewed" && res.status === 409;
        if (behind) return;
        // Kept apart from problem, which the next update clears.
        refused = await refusal(res);
        if (!refused)
          problem =
            res.status === 409
              ? "That thread just changed. Check the latest message and try again."
              : "That didn’t go through. Check the thread before you try again.";
        return;
      }
      let state: View | undefined = await res.json(),
        at = seen;
      // An update that arrived meanwhile may be older or newer than this response.
      // A fresh read can't be older than the command. Connecting restarts the stream, and
      // the consent dialog needs the answer now, so that one is used as it is.
      const settled = () => op === "connect" || updates === at;
      for (let i = 0; i < 3 && state !== undefined && !settled(); i++) {
        at = updates;
        state = await read(path);
      }
      if (state !== undefined && settled()) receive(state);
      // Couldn't tell which is newer. Subscribing again starts from the latest.
      else await load();
      if (!["previewed", "skip"].includes(op)) undoId = "";
      if (op !== "previewed") saved = op === "edit";
      sim = config = false;
      if (
        ![
          "private",
          "share",
          "pause",
          "resume",
          "speed",
          "until",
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
          demo.sync(null);
          started = false;
          stop();
        }
        page = "general";
        example = false;
        selected = "";
        reply = "";
      } else if (["skip", "unskip", "customer"].includes(op)) {
        if (trail[position] !== "dm")
          trail.splice(++position, trail.length, "dm");
        page = "dm";
        selected = "";
      } else if (
        [
          "timeout",
          "inbound",
          "approve",
          "check",
          "book",
          "convert",
        ].includes(op)
      ) {
        page = "dm";
        selected = c?.profile.id ?? "";
        reply = "";
      }
      if (op === "connect") load(true);
    } catch {
      problem = "That didn’t go through. Check the thread before you try again.";
    } finally {
      intent = null;
      busy = false;
      const failed = !!(problem || refused);
      if (failed && leaving) selected = c?.profile.id ?? "";
      // Nobody clicked this one, so try again instead of leaving the intro unscheduled.
      if ((failed || behind) && op === "previewed") {
        const again = () => {
          problem = refused = "";
          behind = false;
        };
        if (unopened(c)) setTimeout(again, 10000);
        else again();
      }
    }
  }
  // Land where it happened, unless you're watching from the Sales inbox or the job.
  async function skip() {
    const next = coming,
      stay = !slack;
    if (!next) return;
    await run("until", current, String(next.at));
    if (!stay && !problem && !refused)
      await show(next.kind === "recap" ? "general" : "dm", next.person);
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
{#snippet answer(turn: Turn)}
  {const a = $derived(turn.answer)}
  {const target = $derived(contacts.find((c) => c.profile.name === a?.person))}
  <div class={{ bubble: !slack }} aria-live="polite">
    {#if turn.failed}{turn.failed}
      {#if turn === turns.at(-1)}<div class="r actions">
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
    {:else if a.intent === "skip"}Skip {a.person}? I won’t until you
      confirm.
    {:else}{a.person} · {target.status}{/if}
    {#if a && turn === turns.at(-1) && a.intent !== "answer"}<div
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
                ? "The original still goes out unless you save this one."
                : "Nothing goes out until you approve it."}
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
{#snippet when(at: number)}
  {const left = $derived(at - demo.now)}
  {#if left <= 0}now{:else if left < 3600000}at {clockTime(at)}, in
    <b class="countdown" role="timer" aria-live="off">{countdown(left)}</b
    >{:else}{dayLabel(at) === "Today" ? "" : `${weekday(at)} `}at {clockTime(
      at,
    )}{/if}
{/snippet}
{#snippet line(id: string)}
  {const row = $derived(log.find((m) => m.id === id))}
  {#if row?.event}{@render event(row.event)}
  {:else if row?.from === "dm"}{@render answer(row.turn!)}
  {:else if row}{@render text(row.text)}{/if}
{/snippet}
{#snippet event(m: Event)}
  {const c = $derived(m.contact)}
  {const last = $derived(!!c && newest.get(c) === m.id)}
  {const live = $derived(last && c === current)}
  {@render text(m.text)}
  {#if m.quote && !(m.draft && c === current && !c?.revision)}<div
      class="quoted"
    >
      {m.quote}
    </div>{/if}
  {#if m.id === "note"}{@render whyButton("See who I ruled out")}
  {:else if c && live}<div class="live" data-tour="thread">
      {@render card(c)}
    </div>
  {:else if c && last}
    {#if c === undo}<div class="r">
        {#if !m.id.startsWith("note:")}<span role="status">
            Okay, I won’t message {first(c)}.
          </span>{/if}<button
          class="outline"
          disabled={busy}
          onclick={() => run("unskip", c)}
        >
          Undo
        </button>
      </div>
    {:else if c.blocked}<div class="dim">{stopped(c)}</div>
    {:else if typing(c)}<Typing name={first(c)} />
    {:else if !c.pending && (c.choices.length || !c.revision)}<div
        class="r actions"
      >
        <button class="outline" onclick={() => show("dm", c.profile.id)}>
          Review {c.choices.length ? "reply" : "draft"}
        </button>
      </div>{/if}
  {/if}
{/snippet}
{#snippet bubble(m: Event)}
  {const c = $derived(m.contact)}
  <div class="bubble">{m.text}</div>
  {#if m.quote}<div class="quote">{m.quote}</div>{/if}
  {#if c && c === current && newest.get(c) === m.id}
    {#if c.drafting}<div class="bubble">{@render writing()}</div>
    {:else if typing(c)}<div class="bubble"><Typing name={first(c)} /></div>
    {:else if !data?.paused && !c.blocked && (c.due || c.awaitingPreview)}<small
        class="dim"
      >
        {#if c.due}Sending {@render when(c.due)}{:else}Open it in Slack to start
          the 15-minute window.{/if}
      </small>{/if}
    <div class="live r actions">
      <button class="outline" onclick={() => show("dm", c.profile.id)}>
        Open in Slack <ArrowRight />
      </button><button onclick={() => show("job")}>
        View all {contacts.length} connections
      </button>
    </div>{/if}
{/snippet}
{#snippet profileButton(c: ContactRow)}
  <button
    class="outline profile-button"
    aria-haspopup="dialog"
    onpointerenter={() => loadLinkedIn().catch(() => {})}
    onclick={() => openProfile(c._id)}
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
  <div class="r actions" data-tour="veto">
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
    {@render privacy(c)}
    <button class="outline" onclick={() => show("job")}>My referrals</button>
    {#if c.private}<small>Sales can’t see this thread.</small>{/if}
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
{#snippet introduction(c: ContactRow)}
  {#if saved}<p role="status">Saved. You’ve got a fresh 15 minutes.</p>{/if}
  <p>
    {#if data?.paused}New intros are paused.
    {:else if c.due}I’ll send this {@render when(c.due)}, unless you skip or pause.
    {:else}You’ll have at least 15 minutes to make changes.{/if}
  </p>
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
          !c.due ||
          !draft.trim() ||
          !validCalendar(draft, false)}
        onclick={() => run("edit", c, draft)}
      >
        Save draft
      </button><button onclick={() => (editing = false)}>Cancel</button><small>
        {data?.paused
          ? "Resume to save."
          : !validCalendar(draft, false)
            ? "Remove the calendar link from your intro."
            : "The original stays scheduled until you save. Saving restarts the 15 minutes."}
      </small>
    </div>
  {:else}<div class="quoted" data-tour="preview">
      <Reveal id={key} text={c.opener} />
    </div>{/if}
  <div class="dim reason" data-tour="preview">{c.reason}</div>
  {#if c.source !== "model" && c.source !== "employee"}<div
      class="r dim"
      data-tour="preview"
    >
      {c.notice ?? "From a template. Edit it so it sounds like you."}
      {#if !editing && !data?.paused}{@render redraft(c)}{/if}
    </div>{/if}
{/snippet}
{#snippet card(c: ContactRow)}
  <div class="r person" data-tour="preview">
    {@render identity(c)}
    {@render whyButton()}
  </div>
  {#if c.outgoing}<div class="quoted">
      <b>{c.profile.employee}</b>
      <div>{c.outgoing}</div>
    </div>{/if}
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
  {:else if c.drafting}{@render writing()}
  {:else if c.choices.length}
    <div class="approval" data-tour="approve">
      <div class="r dim">
        <History />
        {c.ranked
          ? "AI-ranked replies"
          : c.source === "model"
            ? "AI draft"
            : "From a template"} · {c.reminder
          ? "Still waiting on you after 4 hours"
          : "Waiting for approval"}
        {#if !editing}{@render redraft(c)}{/if}
      </div>
      {#if c.notice}<div class="dim">{c.notice}</div>{/if}
      <b>Reply to {c.profile.name}</b> from your LinkedIn
      {#if editing && draftKey === key}<textarea
          class="draft-edit"
          aria-label="Reply"
          maxlength="1000"
          bind:value={draft}></textarea>{:else}<div class="draft">
          <Reveal id={key} text={proposed} />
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
          onclick={() => (editing ? (editing = false) : edit(c, proposed))}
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
  {:else if typing(c)}<Typing name={first(c)} />
  {:else if !c.blocked && (c.due || c.awaitingPreview)}{@render introduction(c)}
  {:else if c.revision && (c.blocked || c.rejected)}<div
      class="decision quiet"
    >
      {stopped(c)}
    </div>
    {#if c.rejected}<button class="outline" onclick={() => run("restore", c)}>
        Review again
      </button>{/if}{/if}
  {#if c.blocked}{#if c.revision}{@render privacy(c)}{/if}
  {:else if hiding === c._id && !c.private && !c.booked}{@render hide(c)}
  {:else}{@render controls(c)}{/if}
{/snippet}
{#if viewing && LinkedIn}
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
  {#if consenting}
    <Consent
      {connected}
      {contacts}
      connect={() => run("connect")}
      close={() => {
        consenting = false;
        if (connected) show("dm");
      }}
    />
  {/if}
  <div class="sr-only" role="status">
    {unread ? `Viktor: ${unread} unread` : ""}
  </div>
  <button class="skip" onclick={focusContent}>Skip to conversation</button>
  <nav class="r top" aria-label="Demo views">
    <small>Demo · No real sends</small>
    <button
      class={{ on: page === "general" }}
      aria-current={page === "general"}
      data-tour="general"
      onclick={() => show("general")}
    >
      #general
    </button>
    {#if connected}<button
        class={{ on: page === "dm" }}
        aria-current={page === "dm"}
        data-tour="dm"
        onclick={() => show("dm")}
      >
        Viktor DM
      </button><button
        class={{ on: page === "job" || page === "chat" }}
        aria-current={page === "job" || page === "chat"}
        onclick={() => show("chat", current?.profile.id)}
      >
        Viktor Job
      </button>{/if}<button
      class={{ on: sales }}
      aria-current={sales}
      data-tour="sales"
      onclick={() => show("sales")}
    >
      Sales inbox
    </button>
    <Guide
      {employee}
      page={config ? "settings" : page}
      {connected}
      paused={!!data?.paused}
      {busy}
      hold={editing || consenting}
      contact={current}
      hurry={coming?.kind === "reply" && coming.person === current?.profile.id
        ? skip
        : undefined}
      {run}
      {show}
      {switchEmployee}
    />
    {#if connected && !editing && page === "dm" && current && !current.blocked && !current.pending}<button
        aria-label="Demo controls"
        aria-expanded={controlsOpen}
        onclick={() => {
          controlsOpen = !controlsOpen;
          sim = false;
        }}
      >
        <SlidersHorizontal /><span class="wide">Demo controls</span>
      </button>{/if}
    <DemoClock
      timeline={connected ? timeline : null}
      typist={contacts.find((c) => c.typing)}
      disabled={busy || editing}
      setSpeed={(speed) => run("speed", current, String(speed))}
      {skip}
    />
  </nav>
  {#if controlsOpen && connected && !editing && page === "dm" && current && !current.blocked && !current.pending}<div
      class="r simulator"
      role="region"
      aria-label="Demo controls"
    >
      {#if current.due && current === next && !data?.paused}<button
          aria-expanded={sim} onclick={() => (sim = !sim)}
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
          aria-expanded={sim} onclick={() => (sim = !sim)}
        >
          Simulate reply
        </button>{#if current.linkSent}<button onclick={() => run("book")}>
            Simulate booking
          </button>{/if}{:else}<small class="dim">
          Nothing to simulate right now.
        </small>{/if}
    </div>{/if}
  {#if offline}<div class="notice" role="alert">{offline}</div>{/if}
  {#if refused || problem}<div class="notice" role="alert">
      {refused || problem}
    </div>{/if}
  {#if sim && current && !editing}<div class="r simulator" role="region" aria-label="Scenarios">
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
          {feed}
          dm={connected ? log : []}
          {line}
          {composerSlot}
          paused={!!data?.paused}
          waiting={unread}
        >
          <Message
            id={page === "general" ? "launch" : "viktor"}
            from={page === "general" ? "Sam" : "dm"}
            at={page === "general" ? launched : since}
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
                    data-tour="connect"
                    disabled={busy}
                    onclick={() =>
                      connected ? show("dm") : (consenting = true)}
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
                    data-tour="connect"
                    disabled={busy}
                    onclick={() => (consenting = true)}
                  >
                    {connectLabel}
                  </button>
                {/if}{/if}
          </Message>
        </Slack>{/key}
    {:else}
      <nav class="rail" aria-label="Viktor">
        <img class="workspace-mark" src="/bot.webp" alt="Viktor" /><button
          class={{ current: page === "job" || page === "chat" }}
          aria-current={page === "job" || page === "chat"}
          onclick={() => show(connected ? "chat" : "general")}
        >
          <Briefcase />Jobs
        </button><button
          class={{ current: page === "activity" }}
          aria-current={page === "activity"}
          onclick={() => show(connected ? "activity" : "dm")}
        >
          <Bell />Activity
        </button><button
          class={{ current: sales }}
          aria-current={sales}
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
          openProfile={(c) => openProfile(c._id)}
        />{:else}<aside aria-label="Jobs">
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
      <main tabindex="-1">
        <header class="r">
          <span class="tile">
              <Star />
            </span><h1>Warm intros</h1>
            <button
              class={{ on: page === "chat" && !config }}
              aria-current={page === "chat" && !config}
              onclick={() => show("chat", current?.profile.id)}
            >
              <MessageSquare />Chat
            </button><button
              class={{ on: page === "job" && !config }}
              aria-current={page === "job" && !config}
              onclick={() => show("job")}
            >
              <ListTree />Contents
            </button><button
              class="end"
              aria-label="LinkedIn settings"
              aria-expanded={config}
              onclick={() => (config = !config)}
            >
              <Ellipsis />
            </button>
        </header>
        <section class="center">
          {#if config}<b>LinkedIn · Connected as {team[employee]}</b>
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
            <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard scrolling) -->
            <div class="joblog" role="log" aria-label="Chat with Viktor" aria-relevant="additions" tabindex="0">
              <div class="date">{weekday(since)}, {clockTime(since)}</div>
              {#each log as m (m.id)}
                {#if m.from !== "dm"}<div class="mine"><span class="sr-only">You:</span>{m.text}</div>
                {:else}<div class="post">
                    <img src="/bot.webp" alt="" />
                    <div class="copy">
                      <strong>Viktor</strong>
                      {#if m.event || m.turn.answered}<time>
                          {stamp(m.at)}
                        </time>{/if}
                      {#if m.event}{@render bubble(m.event)}
                      {:else}{@render answer(m.turn)}{/if}
                    </div>
                  </div>{/if}
              {/each}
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
                  <span class="end dim">{c.status}</span
                  >{#if c.blocked === "Skipped"}<button
                      class="on"
                      onclick={() => run("unskip", c)}
                    >
                      Undo
                    </button>{/if}{#if c.opener || !c.blocked}<button
                      class="on"
                      aria-label="{details === c._id ? 'Hide' : 'View'} intro to {c.profile.name}"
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
  #v .live {
    margin-top: 6px;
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
  #v .frame {
    flex: 1;
    min-height: 0;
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
  #v .countdown {
    font-variant-numeric: tabular-nums;
  }
  #v .joblog {
    flex: 1;
    overflow: auto;
    min-height: 0;
    padding: 6px 0 18px;
  }
  #v .joblog > :is(.mine, .post) {
    margin-top: 20px;
  }
  #v .joblog > .mine {
    width: fit-content;
    margin-left: auto;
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
    overflow: auto;
    /* Contains hidden screen-reader text, which would stretch the page. */
    position: relative;
  }
  #v .frame:not(.sl) .center:has(.joblog) {
    min-height: 0;
  }
  #v .sl textarea.draft-edit {
    border: 1px solid #999;
    border-radius: 6px;
    padding: 10px;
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
  #v .sl .copy .quote {
    border-color: #ddd;
  }
  #v .ask-viktor {
    margin-bottom: 14px;
  }
  #v .ask-viktor img {
    border-radius: 50%;
  }
  @media (max-width: 900px), (pointer: coarse) {
    #v .ask textarea {
      min-height: 44px;
      margin: 0;
      padding: 10px 6px;
    }
  }
  @media (max-width: 700px) {
    #v .composer {
      padding: 4px 8px;
    }
    #v .center:has(.joblog) {
      gap: 6px;
      padding-block: 0 8px;
    }
  }
</style>
