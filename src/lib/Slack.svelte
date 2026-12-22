<script lang="ts">
  import { onMount, tick, untrack, type Snippet } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import {
    ArrowLeft,
    ArrowRight,
    House,
    MessagesSquare,
    Search,
    Files,
    Hash,
    ChevronDown,
    CircleQuestionMark,
    History,
    Inbox,
    MessageCircle,
    MessageSquareText,
    Plus,
    Send,
    Shapes,
    Star,
    Bell,
    BellOff,
    Contact,
    UserRoundPlus,
    X,
    FileText,
    SquarePen,
  } from "@lucide/svelte";
  import Message, { avatar, setConversation, text } from "./Message.svelte";
  import Composer from "./Composer.svelte";
  import Popover from "./Popover.svelte";
  import Leaderboard from "./Leaderboard.svelte";
  import { dayLabel, demo } from "./time.svelte";
  import { clockTime, day, storyStart } from "../../convex/time";
  import {
    people,
    channels,
    documents,
    launched,
    posts,
    profiles,
    rooms,
    roomKey,
    title,
    callTime,
    type Post,
    type Member,
    type Timeline,
  } from "./workspace";
  import { answers } from "./messages";
  import type { Employee } from "../../convex/team";
  import type { FunctionReturnType } from "convex/server";
  import type { api } from "../../convex/_generated/api";
  let {
    employee,
    page,
    show,
    back,
    forward,
    connected,
    children,
    composerSlot,
    activity,
    bookings,
    feed,
    dm,
    line,
    paused,
    waiting,
  }: {
    employee: Employee;
    page: string;
    show: (page: string, id?: string) => void;
    back?: () => void;
    forward?: () => void;
    connected: boolean;
    children: Snippet;
    composerSlot: Snippet;
    activity: { name: string; id: string; status: string; reason: string }[];
    bookings: FunctionReturnType<typeof api.intros.view>["bookings"];
    /** What Viktor posted on his own. */
    feed: Timeline["posts"];
    /** Viktor’s DM, oldest first. The page renders each message with `line`. */
    dm: Pick<Post, "id" | "from" | "at" | "text">[];
    line: Snippet<[id: string]>;
    paused: boolean;
    /** Replies in Viktor’s DM this employee hasn’t seen. */
    waiting: number;
  } = $props();
  let store = $state<{
    sent: Post[];
    drafts: Record<string, string>;
    stars: string[];
    muted: string[];
    /** Last message each employee has read, per conversation. */
    read: Record<string, string>;
    reactions: Record<string, Record<string, Member[]>>;
    /** Sam’s post is page markup, so keep its words here for search. */
    launch?: Post;
  }>({
    sent: [],
    drafts: {},
    stars: [],
    muted: [],
    read: {},
    reactions: {},
  });
  let panel = $state(""),
    query = $state(""),
    files = $state(false),
    channelsOpen = $state(true),
    dmsOpen = $state(true),
    appsOpen = $state(true),
    search = $state<HTMLInputElement>(),
    composer = $state<HTMLTextAreaElement>(),
    log = $state<HTMLDivElement>(),
    sidebar = $state<HTMLElement>(),
    thread = $state(""),
    replyLog = $state<HTMLDivElement>(),
    also = $state(false),
    /** First unread message when this conversation was opened. */
    fresh = $state(""),
    recent = $state<string[]>([]),
    /** Teammates about to answer, and whether they are typing yet. */
    typing = $state<Partial<Record<Member, boolean>>>({});
  const timers: ReturnType<typeof setTimeout>[] = [];
  export function closePanel() {
    panel = "";
    files = false;
  }
  const room = $derived(roomKey(page, employee)),
    draftKey = $derived(employee + "-" + room),
    draft = $derived(store.drafts[draftKey] ?? ""),
    replyKey = $derived(draftKey + "#" + thread),
    starred = $derived(store.stars.includes(draftKey)),
    muted = $derived(store.muted.includes(draftKey));
  const teammates = $derived(
    (Object.keys(people) as Member[]).filter((p) => p !== employee),
  );
  const directory = $derived<Member[]>([employee, ...teammates]);
  // Like Slack, the sidebar lists people you've talked to. Directories has everyone.
  const chats = $derived(
    directory.filter(
      (p) =>
        p === employee ||
        p === page ||
        store.stars.includes(readKey(p)) ||
        inRoom(p).length,
    ),
  );
  const about = $derived(page === "dm" ? undefined : profiles[page as Member]);
  // Everyone still waiting is under My referrals.
  const active = $derived(
    activity.filter((a) => !["Queued", "Paused"].includes(a.status)),
  );
  // Built from what Sales can see now, so making a thread private removes its post.
  const booked = $derived(
    bookings.map((b): Post => {
      const first = b.name.split(" ")[0];
      return {
        id: "booked-" + b.person,
        room: "#sales",
        from: "dm",
        at: b.at,
        lead: b.person,
        text: `${b.name}, ${b.role} at ${b.company}, booked a demo with Sam${b.callAt ? ` for ${callTime(b.callAt)}` : ""}. ${b.employee} ${b.workedTogether ? `used to work with ${first} and ` : ""}made the intro.`,
      };
    }),
  );
  const all = $derived(
    [
      ...posts,
      ...booked,
      ...feed
        .filter((p) => p.room !== "dm")
        .map(({ _id: id, room, at, body: text, board }): Post => {
          return { id, room, at, text, from: "dm", board };
        }),
      ...dm.map((m): Post => ({ ...m, room: roomKey("dm", employee) })),
      ...store.sent,
    ].sort((a, b) => a.at - b.at),
  );
  const inRoom = (r: string) =>
    all.filter((m) => m.room === roomKey(r, employee) && (!m.parent || m.also));
  const repliesTo = (id: string) => all.filter((m) => m.parent === id);
  const root = $derived(all.find((m) => m.id === thread));
  const threads = $derived(
    [
      "launch",
      ...all
        .filter((m) => rooms.some((r) => roomKey(r, employee) === m.room))
        .map((m) => m.id),
    ].filter((id) => repliesTo(id).length),
  );
  // Sam’s launch post and Viktor’s introduction live in the page, not in the posts.
  const launch: Post = {
    id: "launch",
    room: "general",
    from: "Sam",
    at: launched,
    text: "",
  };
  const intro: Post = {
    id: "viktor",
    room: "dm",
    from: "dm",
    at: storyStart,
    text: "",
  };
  const head = (r: string) =>
    r === "general" ? launch : r === "dm" && !dm.length ? intro : undefined;
  /** A conversation, oldest first. */
  function timeline(r: string) {
    const list = inRoom(r),
      own = head(r);
    if (!own) return list;
    const later = list.findIndex((m) => m.at > own.at);
    return list.toSpliced(later < 0 ? list.length : later, 0, own);
  }
  const lines = $derived(timeline(page)),
    newest = $derived(lines.at(-1)?.id);
  const today = Math.floor(storyStart / day) * day;
  /** Unfinished messages and thread replies, for Drafts & sent. */
  const drafts = $derived(
    rooms.flatMap((r) => {
      const key = readKey(r),
        roots = timeline(r).filter((m) => !m.parent);
      return [
        { r, id: "", text: store.drafts[key] },
        ...roots.map(({ id }) => ({
          r,
          id,
          text: store.drafts[key + "#" + id],
        })),
      ].filter((d) => d.text?.trim());
    }),
  );
  const readKey = (r: string) => employee + "-" + roomKey(r, employee);
  function unread(r: string) {
    const list = timeline(r);
    // Until someone opens a conversation, they've read up to their own last message,
    // everything from earlier days, and in #general everything before the launch.
    // Connecting opens Viktor's DM, so it has nothing unread before that.
    const own = r === "general" ? launched : today;
    const last =
      store.read[readKey(r)] ??
      (r === "dm"
        ? list.at(-1)
        : list.findLast((m) => m.from === employee || m.at < own)
      )?.id;
    const at = list.findIndex((m) => m.id === last);
    // The last message they read can be gone, such as a note that a draft replaced.
    if (last && at < 0) return [];
    return list.slice(at + 1).filter((m) => m.from !== employee);
  }
  // An unread channel turns bold. Only a direct message gets a number, and Viktor's
  // counts the replies that wait for an answer.
  const badge = (r: string) =>
    r === "dm" ? waiting : channels.includes(r) ? 0 : unread(r).length;
  const badges = $derived(directory.reduce((sum, r) => sum + badge(r), 0));
  function markRead(r: string) {
    store.read[readKey(r)] = timeline(r).at(-1)?.id ?? "";
  }
  setConversation({
    get reader() {
      return employee;
    },
    reactions: (id) => store.reactions[id],
    react(id, reactions) {
      store.reactions[id] = reactions;
      save();
    },
    replies: repliesTo,
    thread: openThread,
    unread(id) {
      const at = lines.findIndex((m) => m.id === id);
      store.read[readKey(page)] = lines[at - 1]?.id ?? "";
      fresh = id;
      save();
    },
    remove: (id) =>
      store.sent.some((m) => m.id === id && m.from === employee && !m.deleted)
        ? () => {
            const m = store.sent.find((m) => m.id === id)!;
            if (repliesTo(id).length) {
              m.text = "This message was deleted.";
              m.deleted = true;
              delete store.reactions[id];
            } else {
              store.sent = store.sent.filter((m) => m.id !== id);
              if (thread === id) thread = "";
            }
            // The last message read may be the one that's gone.
            markRead(page);
            save();
          }
        : undefined,
  });
  async function openThread(id: string) {
    thread = id;
    also = false;
    await tick();
    if (replyLog) replyLog.scrollTop = replyLog.scrollHeight;
    document
      .querySelector<HTMLTextAreaElement>(".thread-pane textarea")
      ?.focus({ preventScroll: true });
  }
  const sameDay = (a: Post, b: Post) =>
    Math.floor(a.at / day) === Math.floor(b.at / day);
  /**
   * Slack hides the name when someone posts again within five minutes. Viktor always
   * keeps his, because each of his messages is its own event.
   */
  const follows = (post: Post, before?: Post) =>
    !!before &&
    before.from === post.from &&
    post.from !== "dm" &&
    sameDay(before, post) &&
    !post.also &&
    post.id !== fresh &&
    post.at - before.at <= 5 * 60000;
  /** Too narrow for two panes: an open thread replaces the conversation. */
  const narrow = new MediaQuery("max-width: 960px");
  const nav = [
    { label: "Home", icon: House },
    { label: "DMs", icon: MessagesSquare },
    { label: "Activity", icon: Bell },
    { label: "Files", icon: Files },
  ];
  const needle = $derived(query.trim().toLowerCase());
  const hits = (r: string) =>
    needle
      ? [...(store.launch ? [store.launch] : []), ...all].filter(
          (m) =>
            m.room === roomKey(r, employee) &&
            m.text.toLowerCase().includes(needle),
        )
      : [];
  const matches = $derived(
    rooms.filter(
      (r) => title(r).toLowerCase().includes(needle) || hits(r).length,
    ),
  );
  /** The text around a match, split so the match can be marked. */
  function excerpt(value: string) {
    const at = value.toLowerCase().indexOf(needle),
      end = at + needle.length;
    const from = at > 60 ? value.indexOf(" ", at - 40) + 1 : 0;
    return [
      (from ? "…" : "") + value.slice(from, at),
      value.slice(at, end),
      value.slice(end),
    ];
  }
  async function jump(r: string, id?: string) {
    show(r);
    await tick();
    if (id) openThread(id);
  }
  function save() {
    sessionStorage.setItem("workspace", JSON.stringify(store));
  }
  onMount(() => {
    const saved = sessionStorage.getItem("workspace");
    if (saved) store = { ...store, ...JSON.parse(saved) };
    // Older versions saved messages with no id, or two with the same one.
    const ids = new Set<string>();
    for (const m of store.sent) {
      if (!m.id || ids.has(m.id)) m.id = "s" + crypto.randomUUID();
      ids.add(m.id);
    }
    teammates.forEach(answer);
    return () => timers.forEach(clearTimeout);
  });
  $effect(() => {
    const opened = page;
    untrack(() => {
      thread = "";
      fresh = unread(opened)[0]?.id ?? "";
      recent = [opened, ...recent.filter((r) => r !== opened)].slice(0, 8);
      markRead(opened);
      save();
    });
  });
  // New messages count as read while their conversation is on screen.
  $effect(() => {
    if (!newest || panel || (files && currentFiles.length)) return;
    untrack(() => {
      markRead(page);
      save();
    });
  });
  // Follow new messages, unless the reader has scrolled up.
  $effect.pre(() => {
    if (!newest || !log) return;
    if (log.scrollHeight - log.scrollTop - log.clientHeight < 40)
      tick().then(() => log?.scrollTo({ top: log.scrollHeight }));
  });
  /** Open at the first unread message, or at the latest one. */
  function settle(node: HTMLDivElement) {
    // Wait for the saved messages and the unread line. On mount this would otherwise
    // run first, and saving here would erase the saved workspace.
    tick().then(() => {
      node.scrollTop = node.scrollHeight;
      const first =
        node.querySelector<HTMLElement>(".new") ??
        node.querySelector<HTMLElement>(".thread-start");
      if (first)
        node.scrollTop = Math.min(node.scrollTop, first.offsetTop - 12);
      const letter = [...node.querySelectorAll(".letter p")];
      if (!letter.length) return;
      store.launch = {
        id: "launch",
        room: "general",
        from: "Sam",
        at: launched,
        text: letter
          .map((p) => p.textContent.replace(/\s+/g, " ").trim())
          .join(" "),
      };
      save();
    });
  }
  async function open(name: string) {
    panel = name;
    query = "";
    if (name === "Search") {
      await tick();
      search?.focus();
    }
  }
  // Phones have no sidebar, so Home lists the conversations there.
  function home() {
    if (sidebar?.offsetParent) show("general");
    else open("Home");
  }
  const toggle = (list: string[], key: string) =>
    list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
  const subject = (id: string) =>
    all.find((m) => m.id === id)?.text ?? "Warm intros";
  function write(key: string, value: string) {
    store.drafts[key] = value;
    save();
  }
  /** A teammate answers your first DM, then gets back to work. */
  function answer(from: Member) {
    const chat = store.sent.filter((m) => m.room === roomKey(from, employee));
    if (
      from in typing ||
      !chat.some((m) => m.from === employee) ||
      chat.some((m) => m.from === from)
    )
      return;
    typing[from] = false;
    timers.push(
      setTimeout(() => (typing[from] = true), 1500),
      setTimeout(async () => {
        delete typing[from];
        store.sent.push({
          id: "s" + crypto.randomUUID(),
          room: roomKey(from, employee),
          from,
          text: answers[from],
          at: demo.now,
        });
        if (page === from) markRead(from);
        save();
        await tick();
        if (page === from && log) log.scrollTop = log.scrollHeight;
      }, 4500),
    );
  }
  async function post(key: string, parent?: string) {
    const body = store.drafts[key]?.trim();
    if (!body) return;
    store.sent.push({
      id: "s" + crypto.randomUUID(),
      room,
      from: employee,
      text: body,
      at: demo.now,
      parent,
      also: !!parent && also,
    });
    write(key, "");
    if (!parent || also) {
      fresh = "";
      markRead(page);
      save();
    }
    also = false;
    await tick();
    for (const list of parent ? [replyLog, log] : [log])
      if (list) list.scrollTop = list.scrollHeight;
    if (!parent) composer?.focus();
    teammates.forEach(answer);
  }
  const currentFiles = $derived(documents.filter((d) => d.room === page));
</script>

<svelte:window
  onkeydown={(e) => {
    if (document.querySelector("dialog[open]")) return;
    if (e.key === "Escape" && !document.querySelector(":popover-open")) {
      if (panel) panel = "";
      else thread = "";
    }
    if ((e.metaKey || e.ctrlKey) && e.key === "k") {
      e.preventDefault();
      open("Search");
    }
  }}
/>
{#snippet entry(r: string, role = "")}
  {const count = $derived(page === r ? 0 : badge(r))}
  {const quiet = $derived(store.muted.includes(readKey(r)))}
  <button
    class={[
      "r entry",
      {
        active: page === r && !panel,
        unread: page !== r && !quiet && (count || unread(r).length),
        quiet,
      },
    ]}
    aria-current={page === r && !panel}
    onclick={() => show(r)}
  >
    {#if channels.includes(r)}<Hash /><span>
        {title(r).slice(1)}
      </span>{:else}<span class={["who", { online: r !== "dm" }]}>
        {@render avatar(r)}
      </span><span>
        {title(r)}{#if r === employee}<span class="you">
            you
          </span>{/if}{#if role}<small>{role}</small>{/if}
      </span>{/if}
    {#if store.stars.includes(readKey(r))}<Star
        fill="currentColor"
        role="img"
        aria-label="Starred"
      />{/if}
    {#if count && !quiet}<span
        class="badge"
        role="img"
        aria-label="{count} unread"
      >
        {count}
      </span>{/if}
  </button>
{/snippet}
{#snippet hit(r: string, m: Post)}
  {const [before, match, after] = $derived(excerpt(m.text))}
  <button class="hit" onclick={() => jump(r, m.parent)}>
    {@render avatar(m.from)}
    <span>
      <b>{title(m.from)}</b>
      <time>
        {dayLabel(m.at) === "Today" ? "" : `${dayLabel(m.at)} at `}{clockTime(
          m.at,
        )}
      </time>
      <span class="excerpt">{before}<mark>{match}</mark>{after}</span>
    </span>
  </button>
{/snippet}
{#snippet docs(list: typeof documents)}
  {#each list as doc}<details>
      <summary><FileText size={17} /> {doc.name}</summary>
      <p>{doc.body}</p>
    </details>{/each}
{/snippet}
{#snippet message(post: Post, before?: Post)}
  <Message
    id={post.id}
    from={post.from}
    at={post.at}
    reactions={post.reactions}
    compact={follows(post, before)}
    threaded={!post.parent && page !== "dm"}
  >
    {#if post.also && !before?.parent}<button
        class="context"
        onclick={() => openThread(post.parent!)}
      >
        replied to a thread: <span>{subject(post.parent!)}</span>
      </button>{/if}
    {#if page === "dm"}{@render line(post.id)}
    {:else}{@render text(post.text)}{/if}
    {#if post.board}<Leaderboard board={post.board} />{/if}
    {#if post.lead}<div class="r actions">
        <button class="outline" onclick={() => show("sales", post.lead)}>
          Open in Sales inbox
        </button>
      </div>{/if}
  </Message>
{/snippet}
{#snippet threadPane(heading: "h1" | "h2")}
  {const replies = $derived(repliesTo(thread))}
  <section class="thread-pane" aria-label="Thread">
    <header class="r">
      <svelte:element this={heading}>Thread</svelte:element>
      <button
        class="end"
        aria-label="Close thread"
        onclick={() => (thread = "")}
      >
        <X />
      </button>
    </header>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard scrolling) -->
    <div
      class="log"
      bind:this={replyLog}
      role="log"
      aria-label="Thread in {title(page)}"
      aria-relevant="additions"
      tabindex="0"
    >
      {#if root}{@render message(root)}{:else}{@render children()}{/if}
      {#if replies.length}<div class="count">
          <span>
            {replies.length}
            {replies.length === 1 ? "reply" : "replies"}
          </span>
        </div>{/if}
      {#each replies as reply, i (reply.id)}
        {@render message({ ...reply, also: false }, replies[i - 1])}
      {/each}
    </div>
    <Composer
      bind:value={() => store.drafts[replyKey] ?? "", (v) => write(replyKey, v)}
      bind:also
      label="Reply to thread"
      placeholder="Reply…"
      sendLabel="Send reply"
      channel={title(page)}
      send={() => post(replyKey, thread)}
    />
  </section>
{/snippet}
<div class="r searchbar" role="navigation" aria-label="History and search">
  <button aria-label="Back" disabled={!back} onclick={back}>
    <ArrowLeft />
  </button>
  <button aria-label="Forward" disabled={!forward} onclick={forward}>
    <ArrowRight />
  </button>
  <Popover aria-label="History">
    {#snippet trigger()}<History />{/snippet}
    {#snippet content(close)}<div class="menu">
        <b>Recent</b>
        {#each recent as r}<button
            onclick={() => {
              close();
              show(r);
            }}
          >
            {title(r)}
          </button>{/each}
      </div>{/snippet}
  </Popover>
  <span class="r">
    <button onclick={() => open("Search")}><Search />Search Viktor</button>
  </span>
  <a
    class="help"
    href="https://slack.com/help"
    target="_blank"
    rel="noreferrer"
    aria-label="Slack help"
  >
    <CircleQuestionMark />
  </a>
</div>
<div class={["workspace", { browsing: panel }]}>
  <div class="dock" role="navigation" aria-label="Workspace">
    <img src="/bot.webp" alt="Viktor" />
    {#each nav as n}<button
        class={{ lit: n.label === (panel || "Home") }}
        aria-current={n.label === (panel || "Home")}
        onclick={() => (n.label === "Home" ? home() : open(n.label))}
      >
        <n.icon />{n.label}
        {#if n.label === "Activity" && waiting}<span
            class="dot"
            role="img"
            aria-label="{waiting} unread"
          ></span>{/if}
        {#if n.label === "DMs" && badges}<span class="badge">
            {badges}
          </span>{/if}
      </button>{/each}
    <button class="create" aria-label="New message" onclick={() => open("DMs")}>
      <Plus />
    </button>
    <button
      class="profile"
      aria-label="My notes"
      onclick={() => show(employee)}
    >
      {@render avatar(employee, true)}
    </button>
  </div>
  <aside bind:this={sidebar} aria-label="Channels and direct messages">
    <div class="r team">
      Viktor
      <button class="end" aria-label="New message" onclick={() => open("DMs")}>
        <SquarePen />
      </button>
    </div>
    {#each [{ name: "Threads", icon: MessageSquareText }, { name: "Drafts & sent", icon: Send }, { name: "Directories", icon: Contact }] as item}<button
        class={["r entry lead", { active: panel === item.name }]}
        aria-current={panel === item.name}
        onclick={() => open(item.name)}
      >
        <item.icon />{item.name}
      </button>{/each}
    <hr />
    <button
      class="r entry section"
      aria-expanded={channelsOpen}
      onclick={() => (channelsOpen = !channelsOpen)}
    >
      <Hash /><ChevronDown />Channels
    </button>
    {#if channelsOpen}{#each channels as ch}{@render entry(ch)}{/each}
    {:else if channels.includes(page)}{@render entry(page)}{/if}
    <button
      class="r entry section"
      aria-expanded={dmsOpen}
      onclick={() => (dmsOpen = !dmsOpen)}
    >
      <MessagesSquare /><ChevronDown />Direct messages
    </button>
    {#if dmsOpen}{#each chats as p}{@render entry(p)}{/each}
    {:else if about}{@render entry(page)}{/if}
    <button
      class="r entry section"
      aria-expanded={appsOpen}
      onclick={() => (appsOpen = !appsOpen)}
    >
      <Shapes /><ChevronDown />Agents & apps
    </button>
    {#if appsOpen || page === "dm"}{@render entry("dm")}{/if}
  </aside>
  <main tabindex="-1">
    {#if thread && !panel && narrow.current}{@render threadPane("h1")}{:else}
      <header class="r">
        {#if panel}<h1>{panel}</h1>
          <button
            class="end"
            aria-label="Close panel"
            onclick={() => (panel = "")}
          >
            <X />
          </button>
        {:else}<button
            class="mobile"
            aria-label="All conversations"
            onclick={home}
          >
            <ArrowLeft />
            {#if waiting}<span class="dot"></span>{/if}
          </button>
          <button
            aria-label="Star conversation"
            aria-pressed={starred}
            onclick={() => {
              store.stars = toggle(store.stars, draftKey);
              save();
            }}
          >
            <Star
              fill={starred ? "#e8912d" : "none"}
              color={starred ? "#e8912d" : "currentColor"}
            />
          </button>
          {#if channels.includes(page)}<h1>
              <span class="hash">#</span>{title(page).slice(1)}
            </h1>{:else}{@render avatar(page)}
            <h1>{title(page)}</h1>{/if}
          <div class="r end">
            {#if channels.includes(page)}<button
                class="members"
                data-tip="View members"
                onclick={() => open("Directories")}
              >
                {#each ["Sam", "Leo", "dm"] as face}{@render avatar(
                    face,
                  )}{/each}{Object.keys(people).length + 1}<span class="unseen">
                  members
                </span>
              </button>{/if}

            <button
              aria-label={muted ? "Unmute conversation" : "Mute conversation"}
              data-tip={muted ? "Unmute" : "Mute"}
              onclick={() => {
                store.muted = toggle(store.muted, draftKey);
                save();
              }}
            >
              {#if muted}<BellOff />{:else}<Bell />{/if}
            </button>
            <button
              aria-label="Search workspace"
              data-tip="Search"
              onclick={() => open("Search")}
            >
              <Search />
            </button>
          </div>{/if}
      </header>
      {#if panel}
        <section class="browse">
          {#if panel === "Search"}<input
              bind:this={search}
              bind:value={query}
              aria-label="Search Viktor"
              placeholder="Search messages, people and channels"
            />
            {#each matches as r (r)}{@render entry(
                r,
              )}{#each hits(r) as m (m.id)}{@render hit(r, m)}{/each}{:else}<p>
                No matching conversations.
              </p>{/each}
          {:else if panel === "Files"}{@render docs(documents)}
          {:else if panel === "Threads"}
            {#each threads as id}<button
                onclick={() => {
                  const parent = all.find((m) => m.id === id);
                  jump(
                    rooms.find((r) => roomKey(r, employee) === parent?.room) ??
                      "general",
                    id,
                  );
                }}
              >
                {subject(id)} · {repliesTo(id).length}
                {repliesTo(id).length === 1 ? "reply" : "replies"}
              </button>{/each}
          {:else if panel === "Activity"}
            {#each activity as a}<button onclick={() => show("dm", a.id)}>
                {a.name} · {a.status}
              </button>{/each}
            <button onclick={() => show("general")}>
              Sam Lee posted in #general · Warm intros
            </button>
          {:else if panel === "Drafts & sent"}
            {#each drafts as { r, id, text: body } (r + id)}<button
                onclick={() => jump(r, id)}
              >
                {id ? "Draft reply" : "Draft"} · {title(r)}: {body}
              </button>{:else}<p>No drafts.</p>{/each}
            {#each store.sent
              .filter((m) => m.from === employee && !m.deleted)
              .toReversed() as m}{#each rooms.filter((r) => roomKey(r, employee) === m.room) as r}<button
                  onclick={() => show(r)}
                >
                  {title(r)} · {m.text}
                </button>{/each}{/each}
          {:else}
            {#if panel !== "DMs"}{#each channels as ch}{@render entry(
                  ch,
                )}{/each}
              <hr />{/if}
            {#if panel === "Home"}{#each chats as p}{@render entry(p)}{/each}
            {:else}{#each directory as p}{@render entry(
                  p,
                  profiles[p].role,
                )}{/each}{/if}{@render entry("dm")}
            {#if panel !== "DMs"}<hr />
              {#each panel === "Home" ? ["Threads", "Drafts & sent"] : ["Threads", "Files", "Activity", "Drafts & sent"] as name}<button
                  onclick={() => open(name)}
                >
                  {name}
                </button>{/each}{/if}
          {/if}
        </section>
      {:else}
        <div class="r tabs">
          <button
            class={{ chosen: !files }}
            aria-current={!files}
            onclick={() => (files = false)}
          >
            <MessageCircle />Messages
          </button>
          {#if currentFiles.length}<button
              class={{ chosen: files }}
              aria-current={files}
              onclick={() => (files = true)}
            >
              <Files />Files
            </button>{/if}
          {#if page === "#sales"}<button onclick={() => show("sales")}>
              <Inbox />Sales inbox
            </button>{/if}
          {#if page === "dm" && connected}<button onclick={() => show("job")}>
              <UserRoundPlus />My referrals
            </button>{/if}
        </div>
        {#if files && currentFiles.length}<section class="browse">
            {@render docs(currentFiles)}
          </section>
        {:else}
          <!-- svelte-ignore a11y_no_noninteractive_tabindex (keyboard scrolling) -->
          {#key page}<div
              class="log"
              bind:this={log}
              {@attach settle}
              role="log"
              aria-label="Messages in {title(page)}"
              aria-relevant="additions"
              tabindex="0"
            >
              {#if about}<div class="intro">
                  {@render avatar(page, true)}
                  <strong>{title(page)}</strong>
                  <p>{about.role} · {about.city} · Joined {about.joined}</p>
                  <p>
                    {#if page === employee}This is your space. Draft messages,
                      list your to-dos, or keep links handy. Only you can see
                      it.
                    {:else}This conversation is just between
                      <span class="mention">@{title(page)}</span> and you.{/if}
                  </p>
                </div>{/if}
              {#each lines as post, i (post.id)}
                {const before = $derived(lines[i - 1])}
                {#if !before || !sameDay(before, post)}<div
                    class={["day", { new: post.id === fresh }]}
                  >
                    <b>{dayLabel(post.at)}</b>
                  </div>
                {:else if post.id === fresh}<div class="day new"></div>{/if}
                {#if post === head(page)}{@render children()}
                {:else}{@render message(
                    post,
                    before === head(page) ? undefined : before,
                  )}{/if}
              {/each}
            </div>{/key}
          {#if page === "dm"}
            {#if active.length > 1}<div class="switcher r">
                {#each active as a}<button onclick={() => show("dm", a.id)}>
                    {a.name} · {a.status}
                  </button>{/each}
              </div>{/if}
            {#if connected && paused}<div class="notes">
                New intros are paused.
              </div>{/if}
            {#if connected}{@render composerSlot()}{/if}
          {:else}
            <Composer
              bind:input={composer}
              bind:value={() => draft, (v) => write(draftKey, v)}
              label={"Message " + title(page)}
              typing={typing[page as Member] ? title(page) : ""}
              send={() => post(draftKey)}
            />
          {/if}
        {/if}
      {/if}
    {/if}
  </main>
  {#if thread && !panel && !narrow.current}{@render threadPane("h2")}{/if}
</div>

<style>
  /* Sizes and colours measured from Slack’s web app, September 2026. */
  :global(#v:has(.sl)) {
    display: flex;
    flex-direction: column;
    height: 100dvh;
    min-height: 560px;
    border-radius: 0;
  }
  :global(#v .frame.sl) {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }
  :global(#v .sl) .workspace {
    display: flex;
    flex: 1;
    min-height: 0;
  }
  :global(#v .sl) aside,
  :global(#v .sl) .log,
  :global(#v .sl) .browse {
    overflow: auto;
    scrollbar-width: thin;
  }

  /* Focus rings need 3:1 on the dark sidebar and on the white thread. */
  :global(#v .sl) aside {
    --focus: #e3c9f5;
  }
  :global(#v .sl) .thread-pane {
    --focus: #1264a3;
  }

  /* Top bar */
  :global(#v .sl) .searchbar {
    position: relative;
    flex: none;
    justify-content: center;
    height: 40px;
    color: #f9edffcc;
  }
  :global(#v .sl) .searchbar > :global(button),
  :global(#v .sl) .help {
    justify-content: flex-start;
    min-width: 28px;
    min-height: 28px;
    padding: 0 5px;
    font-size: 13px;
    font-weight: 400;
  }
  :global(#v .sl) .searchbar :global(button svg),
  :global(#v .sl) .help :global(svg) {
    width: 18px;
    height: 18px;
  }
  :global(#v .sl) .searchbar span {
    width: 44%;
    height: 28px;
    margin-left: 4px;
    border-radius: 6px;
    background: #ffffff40;
  }
  :global(#v .sl) .searchbar span:hover {
    background: #ffffff59;
  }
  :global(#v .sl) .searchbar span button {
    width: 100%;
    padding: 0 10px;
    color: #fff;
  }
  :global(#v .sl) .searchbar span :global(svg) {
    width: 14px;
    height: 14px;
  }
  :global(#v .sl) .help {
    display: grid;
    place-items: center;
    position: absolute;
    right: 8px;
    border-radius: 4px;
    color: inherit;
  }
  :global(#v .sl) .searchbar > :global(button:hover:not(:disabled)),
  :global(#v .sl) .help:hover {
    background: #ffffff26;
    color: #fff;
  }

  /* Workspace rail */
  :global(#v .sl) .dock {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    width: 70px;
    padding: 8px 0;
    color: #fff;
  }
  :global(#v .sl) .dock > img {
    width: 36px;
    height: 36px;
    margin-bottom: 2px;
  }
  :global(#v .sl) .dock button {
    position: relative;
    flex-direction: column;
    gap: 4px;
    min-height: 0;
    padding: 0;
    color: #fff;
    font-size: 11px;
    line-height: 14px;
    font-weight: 700;
  }
  :global(#v .sl) .dock button:hover {
    background: none;
  }
  :global(#v .sl) .dock button > :global(svg) {
    width: 36px;
    height: 36px;
    padding: 8px;
    border-radius: 8px;
    transition: padding 0.12s;
  }
  :global(#v .sl) .dock button:hover > :global(svg) {
    padding: 7px;
    background: #f9edff26;
  }
  :global(#v .sl) .dock .lit > :global(svg) {
    background: #f9edff40;
    fill: currentColor;
  }
  :global(#v .sl) .dock .create {
    margin-top: auto;
  }
  :global(#v .sl) .dock .create > :global(svg) {
    border-radius: 50%;
    background: #f9edff40;
  }
  :global(#v .sl) .dock .profile :global(.face) {
    width: 36px;
    height: 36px;
    border-radius: 8px;
  }
  :global(#v .sl) .dock .badge {
    position: absolute;
    top: -3px;
    right: -5px;
  }
  :global(#v .sl) .badge {
    min-width: 18px;
    height: 18px;
    padding: 0 6px;
    border-radius: 9px;
    background: #eabdfc;
    color: #39063a;
    font-size: 12px;
    font-weight: 700;
    line-height: 18px;
    text-align: center;
  }
  :global(#v .sl) .dot {
    position: absolute;
    top: -1px;
    right: 1px;
    width: 8px;
    height: 8px;
    border: 2px solid #3f0e40;
    border-radius: 50%;
    background: #eabdfc;
    box-sizing: content-box;
  }
  :global(#v .sl) .mobile {
    position: relative;
  }
  :global(#v .sl) .mobile .dot {
    border-color: #fff;
    background: #e01e5a;
  }

  /* Sidebar */
  :global(#v .sl) aside {
    width: 288px;
    margin: 0;
    padding: 0 8px 16px;
    border-radius: 8px 0 0;
    background: linear-gradient(#5c2c5e, #512153);
    color: #f9edffcc;
  }
  :global(#v .sl) .team {
    height: 50px;
    margin-bottom: 4px;
    padding-left: 8px;
    color: #fff;
    font-size: 18px;
    font-weight: 900;
    white-space: nowrap;
  }
  :global(#v .sl) .team button {
    width: auto;
    margin: 0 0 0 auto;
    padding: 6px;
    border-radius: 6px;
    color: #fff;
  }
  :global(#v .sl) .team .end :global(svg) {
    width: 18px;
    height: 18px;
  }
  :global(#v .sl) .team button:hover,
  :global(#v .sl) aside .entry:hover {
    background: #f9edff1a;
  }
  :global(#v .sl) aside hr {
    margin: 10px 8px;
    border: 0;
    border-top: 1px solid #f9edff26;
  }
  :global(#v .sl) .entry {
    width: 100%;
    height: 28px;
    min-height: 28px;
    margin: 0;
    padding: 0 8px 0 24px;
    gap: 8px;
    justify-content: flex-start;
    border-radius: 6px;
    color: inherit;
    font-size: 15px;
    font-weight: 400;
    white-space: nowrap;
  }
  :global(#v .sl) .entry.section,
  :global(#v .sl) .entry.lead {
    padding-left: 8px;
  }
  :global(#v .sl) .entry.section:not(hr + *) {
    margin-top: 10px;
  }
  :global(#v .sl) .section > :global(.lucide-hash) {
    padding: 1px;
    border: 1.4px solid;
    border-radius: 4px;
  }
  /* The section icon turns into a caret on hover. */
  :global(#v .sl) .section > :global(svg + svg),
  :global(#v .sl) .section:hover > :global(svg:first-child) {
    display: none;
  }
  :global(#v .sl) .section:hover > :global(svg + svg) {
    display: block;
  }
  :global(#v .sl) .section[aria-expanded="false"] > :global(svg + svg) {
    transform: rotate(-90deg);
  }
  :global(#v .sl) aside .entry.unread {
    color: #fff;
    font-weight: 700;
  }
  :global(#v .sl) .entry.active,
  :global(#v .sl) .entry.active:hover {
    background: #f9edff;
    color: #39063a;
  }
  :global(#v .sl) .quiet:not(.active) {
    opacity: 0.6;
  }
  :global(#v .sl) .entry > :global(svg:last-child:not(:first-child)) {
    margin-left: auto;
    fill: currentColor;
  }
  :global(#v .sl) .entry .badge {
    margin-left: auto;
  }
  :global(#v .sl) .entry :global(img),
  :global(#v .sl) .entry :global(.initial) {
    display: block;
    width: 16px;
    height: 16px;
    border-radius: 4px;
    font-size: 10px;
    line-height: 16px;
  }
  :global(#v .sl) .you {
    margin-left: 6px;
    opacity: 0.7;
  }
  :global(#v .sl) .entry small {
    margin-left: 8px;
    color: #616061;
    font-size: 13px;
    font-weight: 400;
  }
  :global(#v .sl) .online,
  :global(#v .sl) .profile {
    position: relative;
  }
  :global(#v .sl) .online::after,
  :global(#v .sl) .dock .profile::after {
    content: "";
    position: absolute;
    right: -3px;
    bottom: -2px;
    width: 6px;
    height: 6px;
    border: 1.5px solid #572758;
    border-radius: 50%;
    background: #2bac76;
    box-sizing: content-box;
  }
  :global(#v .sl) .dock .profile::after {
    right: -4px;
    bottom: -4px;
    width: 9px;
    height: 9px;
    border: 2.5px solid #3f0e40;
  }
  :global(#v .sl) .active .online::after {
    border-color: #f9edff;
  }
  :global(#v .sl) .browse .online::after {
    border-color: #fff;
  }

  /* Conversation */
  :global(#v .sl) main {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;
    margin: 0;
    border: 0;
    border-radius: 0 8px 8px 0;
    background: #fff;
  }
  :global(#v .sl) header {
    flex: none;
    height: 49px;
    min-height: 49px;
    padding: 0 16px;
    gap: 6px;
    border: 0;
    font-size: 18px;
  }
  :global(#v .sl) :is(h1, h2) {
    margin: 0;
    font-size: 18px;
    font-weight: 900;
  }
  :global(#v .sl) header :is(h1, h2) {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  :global(#v .sl) .hash {
    margin-right: 3px;
  }
  :global(#v .sl) .intro > strong {
    font-weight: 900;
  }
  :global(#v .sl) header button {
    min-width: 28px;
    min-height: 28px;
    padding: 0 5px;
    gap: 5px;
    border-radius: 6px;
    color: #454447;
    font-size: 13px;
    font-weight: 700;
  }
  :global(#v .sl) header button :global(svg) {
    width: 18px;
    height: 18px;
  }
  :global(#v .sl) header button:hover,
  :global(#v .sl) .tabs button:hover {
    background: #1d1c1d0f;
  }
  :global(#v .sl) .members {
    gap: 6px;
    border: 1px solid #1d1c1d21;
  }
  :global(#v .sl) .members :global(img),
  :global(#v .sl) .members :global(.initial) {
    width: 20px;
    height: 20px;
    border-radius: 5px;
    font-size: 11px;
    line-height: 20px;
    box-shadow: 0 0 0 2px #fff;
  }
  :global(#v .sl) .members > :global(* + *) {
    margin-left: -10px;
  }
  :global(#v .sl) .tabs {
    flex: none;
    gap: 4px;
    height: 37px;
    padding: 0 16px;
    border-bottom: 1px solid #1d1c1d21;
  }
  :global(#v .sl) .tabs button {
    position: relative;
    height: 28px;
    min-height: 28px;
    margin-bottom: 7px;
    padding: 0 8px;
    gap: 5px;
    border-radius: 6px;
    color: #616061;
    font-size: 13px;
    font-weight: 700;
  }
  :global(#v .sl) .tabs .chosen {
    color: #1d1c1d;
  }
  :global(#v .sl) .tabs .chosen::after {
    content: "";
    position: absolute;
    inset: auto 0 -8px;
    height: 2px;
    background: #7c3085;
  }
  :global(#v .sl) .tabs .chosen > :global(svg) {
    fill: currentColor;
  }
  :global(#v .sl) .log {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    padding-bottom: 16px;
  }
  /* A short conversation sits just above the composer. */
  :global(#v .sl) .log::before {
    content: "";
    margin-top: auto;
  }
  :global(#v .sl) .log > :global(*) {
    flex: none;
  }
  :global(#v .sl) .intro {
    padding: 24px 20px 12px;
    color: #454447;
  }
  :global(#v .sl) .intro > strong {
    margin-left: 8px;
    color: #1d1c1d;
    font-size: 18px;
    vertical-align: 24px;
  }
  :global(#v .sl) .intro p {
    margin: 0;
  }
  :global(#v .sl) .intro strong ~ p {
    margin-top: 8px;
  }
  :global(#v .sl) .intro > :global(.face) {
    display: inline-grid;
    width: 60px;
    height: 60px;
    border-radius: 12px;
    font-size: 30px;
  }
  :global(#v .sl) .mention {
    padding: 0 2px 1px;
    border-radius: 3px;
    background: #1d9bd11a;
    color: #1264a3;
  }
  :global(#v .sl) .day {
    display: flex;
    align-items: center;
    height: 28px;
    margin: 10px 0 6px;
  }
  :global(#v .sl) .day::before,
  :global(#v .sl) .day::after {
    content: "";
    flex: 1;
    height: 1px;
    background: #1d1c1d21;
  }
  :global(#v .sl) .day b {
    padding: 0 16px;
    border: 1px solid #1d1c1d21;
    border-radius: 24px;
    font-size: 13px;
    line-height: 26px;
  }
  :global(#v .sl) .day.new {
    position: relative;
  }
  :global(#v .sl) .day.new::before,
  :global(#v .sl) .day.new::after {
    background: #e01e5a80;
  }
  :global(#v .sl) .day.new::after {
    content: "New";
    flex: 1;
    height: 18px;
    padding-right: 20px;
    background: linear-gradient(#e01e5a80, #e01e5a80) 0 50% / calc(100% - 54px)
      1px no-repeat;
    color: #e01e5a;
    font-size: 13px;
    font-weight: 700;
    line-height: 18px;
    text-align: right;
  }
  :global(#v .sl) .day.new:empty {
    height: 18px;
    margin: 2px 0;
  }
  :global(#v .sl) .day.new:empty::before {
    display: none;
  }
  :global(#v .sl) .context {
    display: block;
    max-width: 100%;
    min-height: 0;
    padding: 0;
    overflow: hidden;
    color: #616061;
    font-size: 13px;
    font-weight: 400;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  :global(#v .sl) .context:hover {
    background: none;
  }
  :global(#v .sl) .context span {
    color: #1264a3;
  }

  /* Thread */
  :global(#v .sl) .thread-pane {
    display: flex;
    min-height: 0;
    flex: 0 0 clamp(330px, 28vw, 440px);
    flex-direction: column;
    min-width: 0;
    border-left: 1px solid #1d1c1d21;
    border-radius: 0 8px 8px 0;
    background: #fff;
  }
  :global(#v .sl) .workspace:has(> .thread-pane) main {
    border-radius: 0;
  }
  :global(#v .sl) .thread-pane .log {
    flex: 0 1 auto;
    padding-bottom: 12px;
  }
  :global(#v .sl) .thread-pane :global(.replies),
  :global(#v .sl)
    .thread-pane
    :global(.hover button[aria-label="Reply in thread"]) {
    display: none;
  }
  :global(#v .sl) .thread-pane :global(.post) {
    padding-inline: 16px;
  }
  :global(#v .sl) .thread-pane :global(.write) {
    margin: 0 16px;
  }
  :global(#v .sl) .count {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 8px 16px;
    color: #616061;
    font-size: 13px;
  }
  :global(#v .sl) .count::after {
    content: "";
    flex: 1;
    height: 1px;
    background: #1d1c1d21;
  }

  /* Panels */
  :global(#v .sl) .notes,
  :global(#v .sl) .browse {
    padding: 12px 20px;
  }
  :global(#v .sl) .notes {
    padding-block: 6px;
    color: #616061;
    font-size: 13px;
  }
  :global(#v .sl) .browse hr {
    margin: 10px 0;
    border: 0;
    border-top: 1px solid #1d1c1d21;
  }
  :global(#v .sl) .browse button {
    justify-content: flex-start;
    width: 100%;
    min-height: 36px;
    margin: 0;
    padding: 0 12px;
    border-radius: 6px;
    font-size: 15px;
    font-weight: 400;
    overflow-wrap: anywhere;
    text-align: left;
  }
  :global(#v .sl) .browse .entry.unread {
    font-weight: 700;
  }
  :global(#v .sl) .browse button:hover {
    background: #f8f8f8;
  }
  :global(#v .sl) .browse .hit {
    align-items: flex-start;
    margin-bottom: 4px;
    padding: 6px 12px 6px 32px;
  }
  :global(#v .sl) .hit > :global(img),
  :global(#v .sl) .hit > :global(.initial) {
    flex: none;
    width: 24px;
    height: 24px;
  }
  :global(#v .sl) .hit > span {
    min-width: 0;
  }
  :global(#v .sl) .hit .excerpt {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
  :global(#v .sl) mark {
    border-radius: 2px;
    background: #fff3b8;
    color: inherit;
  }
  :global(#v .sl) .browse input {
    width: 100%;
    margin-bottom: 10px;
    padding: 9px 12px;
    border: 1px solid #1d1c1d4d;
    border-radius: 8px;
    background: #fff;
    color: #1d1c1d;
    font: inherit;
  }
  :global(#v .sl) details {
    max-width: 620px;
    padding: 14px 0;
    border-bottom: 1px solid #1d1c1d21;
  }
  :global(#v .sl) summary {
    cursor: pointer;
    font-weight: 700;
  }
  :global(#v .sl) .switcher {
    flex: none;
    flex-wrap: wrap;
    padding: 6px 20px;
    gap: 6px;
  }
  :global(#v .sl) .switcher button {
    min-height: 28px;
    padding: 0 10px;
    border: 1px solid #1d1c1d21;
    border-radius: 14px;
    color: #1264a3;
    font-size: 13px;
    font-weight: 400;
  }
  :global(#v .sl) .switcher button:hover {
    background: #f8f8f8;
  }

  :global(#v .sl) .unseen {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  /* Shared by the page content rendered inside the conversation. */
  :global(#v .sl .menu) {
    min-width: 220px;
  }
  :global(#v .sl .menu b) {
    display: block;
    padding: 0 20px;
    color: #616061;
    font-size: 13px;
  }
  :global(#v .sl .menu button) {
    justify-content: flex-start;
    width: 100%;
    min-height: 28px;
    padding: 0 20px;
    border-radius: 0;
    font-size: 15px;
    font-weight: 400;
  }
  :global(#v .sl .menu img),
  :global(#v .sl .menu .initial) {
    width: 20px;
    height: 20px;
    border-radius: 5px;
    line-height: 20px;
  }
  :global(#v .sl .menu button:hover) {
    background: #1264a3;
    color: #fff;
  }
  :global(#v .sl [data-tip]) {
    position: relative;
  }
  @media (hover: hover) {
    :global(#v .sl [data-tip]:is(:hover, :focus-visible)::before) {
      content: attr(data-tip);
      position: absolute;
      z-index: 5;
      bottom: calc(100% + 6px);
      left: 50%;
      translate: -50%;
      width: max-content;
      max-width: 240px;
      padding: 5px 10px;
      border-radius: 8px;
      background: #1d1c1d;
      color: #fff;
      font:
        700 13px/18px Lato,
        Lato Fallback,
        sans-serif;
      pointer-events: none;
      animation: tip 0.1s 0.25s both;
    }
    :global(#v .sl header [data-tip]:is(:hover, :focus-visible)::before) {
      bottom: auto;
      top: calc(100% + 6px);
    }
    :global(#v .sl header [data-tip]:last-child::before) {
      right: 0;
      left: auto !important;
      translate: 0 !important;
    }
  }
  @keyframes -global-tip {
    from {
      opacity: 0;
    }
  }

  :global(#v .sl) .mobile {
    display: none;
  }
  @media (max-width: 1100px) {
    :global(#v .sl) .thread-pane {
      flex-basis: 330px;
    }
  }
  @media (max-width: 960px) {
    :global(#v .sl) aside {
      width: 200px;
    }
    :global(#v .sl) .dock {
      width: 58px;
    }

    :global(#v .sl) .thread-pane {
      flex: 1;
      border: 0;
    }
  }
  /* Touch-sized tabs fill the row, so the underline sits on its edge. */
  @media (max-width: 900px), (pointer: coarse) {
    :global(#v .sl) .tabs button {
      margin-bottom: 0;
    }
    :global(#v .sl) .tabs .chosen::after {
      bottom: -1px;
    }
  }
  @media (max-width: 700px) {
    :global(#v .sl) .mobile {
      display: flex;
    }
    :global(#v .sl) .workspace {
      flex-direction: column;
    }
    :global(#v .sl) main,
    :global(#v .sl) .thread-pane {
      order: -1;
      border-radius: 0;
    }
    :global(#v .sl) .members {
      display: none;
    }
    /* Like Slack on a phone: tabs under the lists, conversations full screen. */
    :global(#v .sl) .dock {
      display: none;
    }
    :global(#v .sl) .browsing .dock {
      display: flex;
      flex-direction: row;
      gap: 0;
      width: 100%;
      padding: 4px 6px 6px;
      background: white;
      border-top: 1px solid #ddd;
      color: #616061;
      --focus: #1264a3;
    }
    :global(#v .sl) .dock > img,
    :global(#v .sl) .dock .create,
    :global(#v .sl) .dock .profile::after {
      display: none;
    }
    :global(#v .sl) .dock button,
    :global(#v .sl) .dock .profile {
      flex: 1;
      margin: 0;
      color: inherit;
    }
    :global(#v .sl) .dock button > :global(svg),
    :global(#v .sl) .dock button:hover > :global(svg) {
      width: 40px;
      height: 30px;
      padding: 5px;
      background: none;
    }
    :global(#v .sl) .dock .lit,
    :global(#v .sl) .dock .lit:hover {
      color: #611f69;
    }
    :global(#v .sl) .dock .lit > :global(svg),
    :global(#v .sl) .dock .lit:hover > :global(svg) {
      background: #f1ebf2;
    }
    :global(#v .sl) .dock .badge {
      right: calc(50% - 24px);
    }
    :global(#v .sl) .dock .dot {
      right: calc(50% - 18px);
      border-color: #fff;
      background: #e01e5a;
    }
    :global(#v .sl) .notes,
    :global(#v .sl) .browse {
      padding: 8px 12px;
    }
    :global(#v .sl) .switcher {
      flex-wrap: nowrap;
      overflow-x: auto;
      padding: 0 4px;
      white-space: nowrap;
    }
  }
</style>
