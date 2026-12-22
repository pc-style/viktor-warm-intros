<script lang="ts">
  import { onMount, tick, type Snippet } from "svelte";
  import {
    ArrowLeft,
    ArrowRight,
    House,
    MessagesSquare,
    Search,
    Files,
    Hash,
    ChevronDown,
    MessageSquare,
    Send,
    Star,
    Bell,
    Contact,
    Menu,
    X,
    FileText,
    SquarePen,
  } from "@lucide/svelte";
  import {
    people,
    channels,
    documents,
    posts,
    rooms,
    roomKey,
    title,
    profiles,
    dayLabel,
    type Post,
    type Member,
  } from "./workspace";
  import type { Employee } from "../../convex/team";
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
    paused,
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
    paused: boolean;
  } = $props();
  let store = $state<{
    sent: Post[];
    drafts: Record<string, string>;
    stars: string[];
  }>({ sent: [], drafts: {}, stars: [] });
  let panel = $state(""),
    query = $state(""),
    files = $state(false),
    channelsOpen = $state(true),
    dmsOpen = $state(true),
    search = $state<HTMLInputElement>(),
    composer = $state<HTMLTextAreaElement>(),
    log = $state<HTMLDivElement>();
  export function closePanel() {
    panel = "";
    files = false;
  }
  const room = $derived(roomKey(page, employee)),
    draftKey = $derived(employee + "-" + room),
    draft = $derived(store.drafts[draftKey] ?? ""),
    starred = $derived(store.stars.includes(draftKey));
  const directory = $derived([
    employee,
    ...Object.keys(people).filter((p) => p !== employee),
  ]);
  const all = $derived([...posts, ...store.sent]);
  const thread = posts.filter((p) => p.thread);
  const about = $derived(profiles[page as Member]);
  const roomPosts = $derived(all.filter((m) => m.room === room && !m.thread));
  // Like Slack, the sidebar lists people you've talked to. Directories has everyone.
  const recent = $derived(
    directory.filter((p) => {
      const key = roomKey(p, employee);
      return (
        p === employee ||
        p === page ||
        store.stars.includes(employee + "-" + key) ||
        all.some((m) => m.room === key)
      );
    }),
  );
  // Everyone still waiting is under My referrals.
  const active = $derived(
    activity.filter((a) => !["Queued", "Paused"].includes(a.status)),
  );
  // Open where the conversation is: at Sam's launch post in #general, else at the end.
  $effect(() => {
    if (!log || page === "dm") return;
    const post = log.querySelector<HTMLElement>(".thread-start");
    log.scrollTop = post ? post.offsetTop - log.offsetTop : log.scrollHeight;
  });
  const nav = [
    { label: "Home", icon: House },
    { label: "DMs", icon: MessagesSquare },
    { label: "Activity", icon: Bell },
    { label: "Files", icon: Files },
  ];
  const matches = $derived(
    rooms.filter(
      (r) =>
        title(r).toLowerCase().includes(query.toLowerCase()) ||
        all.some(
          (m) =>
            m.room === roomKey(r, employee) &&
            m.text.toLowerCase().includes(query.toLowerCase()),
        ) ||
        (r === "general" && /linkedin|commission|referral/i.test(query)),
    ),
  );
  function save() {
    sessionStorage.setItem("workspace", JSON.stringify(store));
  }
  onMount(() => {
    const saved = sessionStorage.getItem("workspace");
    if (saved) store = JSON.parse(saved);
  });
  async function open(name: string) {
    panel = name;
    query = "";
    if (name === "Search") {
      await tick();
      search?.focus();
    }
  }
  function write(text: string) {
    store.drafts[draftKey] = text;
    save();
  }
  async function send() {
    if (!draft.trim()) return;
    const time = new Date().toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
    store.sent.push({ room, from: employee, text: draft.trim(), time });
    write("");
    await tick();
    if (log) log.scrollTop = log.scrollHeight;
    composer?.focus();
  }
  const currentFiles = $derived(documents.filter((d) => d.room === page));
  const color: Record<string, string> = {
    Leo: "#326e82",
    Alex: "#6251a0",
    Sam: "#ab6048",
  };
  const tints = [
    "#2f6b4f",
    "#8a3f5e",
    "#7a5a1e",
    "#3d5a99",
    "#8c4a2f",
    "#4b6472",
    "#744a8c",
    "#5a6b2a",
    "#9a3b3b",
    "#2b5f8a",
    "#6b5b4b",
  ];
  const tint = (name: string) =>
    color[name] ?? tints[Object.keys(people).indexOf(name) % tints.length];
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === "Escape") panel = "";
    if ((e.metaKey || e.ctrlKey) && e.key === "k") {
      e.preventDefault();
      open("Search");
    }
  }}
/>
{#snippet avatar(name: string, big = false)}
  {#if name === "Nina"}<img
      src="/nina.webp"
      alt=""
    />{:else if name === "dm"}<img src="/bot.webp" alt="" />{:else}<span
      class={big ? "portrait" : "initial"}
      style:background={tint(name)}
    >
      {name[0]}
    </span>{/if}
{/snippet}
{#snippet entry(r: string, role = "")}
  <button
    class={["r entry", { active: page === r && !panel }]}
    onclick={() => show(r)}
  >
    {#if channels.includes(r)}<Hash />{title(r).slice(1)}{:else}{@render avatar(
        r,
      )}{title(r)}{r === employee ? " (you)" : ""}{/if}
    {#if role}<small>{role}</small>{/if}
    {#if store.stars.includes(employee + "-" + roomKey(r, employee))}<Star
        size={13}
        fill="currentColor"
      />{/if}
  </button>
{/snippet}
{#snippet docs(list: typeof documents)}
  {#each list as doc}<details>
      <summary><FileText size={17} /> {doc.name}</summary>
      <p>{doc.body}</p>
    </details>{/each}
{/snippet}
<div class="r searchbar">
  <button aria-label="Back" disabled={!back} onclick={back}>
    <ArrowLeft />
  </button>
  <button aria-label="Forward" disabled={!forward} onclick={forward}>
    <ArrowRight />
  </button>
  <span class="r">
    <button onclick={() => open("Search")}><Search />Search Viktor</button>
  </span>
</div>
<div class="workspace">
  <div class="dock">
    <img src="/bot.webp" alt="Viktor" />
    {#each nav as n}<button
        class={{ lit: n.label === (panel || "Home") }}
        onclick={() => (n.label === "Home" ? show("general") : open(n.label))}
      >
        <n.icon />{n.label}
      </button>{/each}
    <button
      class="profile"
      aria-label="My notes"
      onclick={() => show(employee)}
    >
      {@render avatar(employee, true)}
    </button>
  </div>
  <aside>
    <div class="r team">
      Viktor<button
        class="end"
        aria-label="New message"
        onclick={() => open("DMs")}
      >
        <SquarePen />
      </button>
    </div>
    <button class="r entry" onclick={() => open("Drafts & sent")}>
      <Send />Drafts & sent
    </button>
    <button class="r entry" onclick={() => open("Directories")}>
      <Contact />Directories
    </button>
    <hr />
    <button
      class="r entry"
      aria-expanded={channelsOpen}
      onclick={() => (channelsOpen = !channelsOpen)}
    >
      <ChevronDown />Channels
    </button>
    {#if channelsOpen}{#each channels as ch}{@render entry(ch)}{/each}{/if}
    <hr />
    <button
      class="r entry"
      aria-expanded={dmsOpen}
      onclick={() => (dmsOpen = !dmsOpen)}
    >
      <ChevronDown />Direct messages
    </button>
    {#if dmsOpen}{#each recent as p}{@render entry(p)}{/each}{/if}
    <hr />
    <div class="r entry">Apps</div>
    {@render entry("dm")}
  </aside>
  <main>
    <header class="r">
      <button
        class="mobile"
        aria-label="Browse workspace"
        onclick={() => open("Directories")}
      >
        <Menu />
      </button>
      {#if panel}<strong>{panel}</strong><button
          class="end"
          aria-label="Close panel"
          onclick={() => (panel = "")}
        >
          <X />
        </button>
      {:else}<button
          aria-label="Star conversation"
          aria-pressed={starred}
          onclick={() => {
            store.stars = starred
              ? store.stars.filter((k) => k !== draftKey)
              : [...store.stars, draftKey];
            save();
          }}
        >
          <Star fill={starred ? "#e7af29" : "none"} />
        </button>
        {#if !channels.includes(page)}{@render avatar(page)}{/if}<strong>
          {title(page)}
        </strong><button
          class="end"
          aria-label="Search workspace"
          onclick={() => open("Search")}
        >
          <Search />
        </button>{/if}
    </header>
    {#if panel}
      <section class="browse">
        {#if panel === "Search"}<input
            bind:this={search}
            bind:value={query}
            aria-label="Search Viktor"
            placeholder="Search messages, people and channels"
          />
          {#each matches as r}{@render entry(r)}{:else}<p>
              No matching conversations.
            </p>{/each}
        {:else if panel === "Files"}{@render docs(documents)}
        {:else if panel === "Activity"}
          {#each activity as a}<button onclick={() => show("dm", a.id)}>
              {a.name} · {a.status}
            </button>{/each}
          <button onclick={() => show("general")}>
            Sam Lee posted in #general · Warm introductions
          </button>
        {:else if panel === "Drafts & sent"}
          {#each rooms.filter((r) => store.drafts[employee + "-" + roomKey(r, employee)]) as r}<button
              onclick={() => show(r)}
            >
              Draft · {title(r)}: {store.drafts[
                employee + "-" + roomKey(r, employee)
              ]}
            </button>{:else}<p>No drafts.</p>{/each}
          {#each store.sent
            .filter((m) => m.from === employee)
            .toReversed() as m}{#each rooms.filter((r) => roomKey(r, employee) === m.room) as r}<button
                onclick={() => show(r)}
              >
                {title(r)} · {m.text}
              </button>{/each}{/each}
        {:else}
          {#if panel === "Directories"}{#each channels as ch}{@render entry(
                ch,
              )}{/each}
            <hr />{/if}
          {#each directory as p}{@render entry(
              p,
              profiles[p as Member].role,
            )}{/each}{@render entry("dm")}
          {#if panel === "Directories"}<hr />
            {#each ["Files", "Activity", "Drafts & sent"] as name}<button
                onclick={() => open(name)}
              >
                {name}
              </button>{/each}{/if}
        {/if}
      </section>
    {:else}
      <div class="r tabs">
        <button class={{ chosen: !files }} onclick={() => (files = false)}>
          <MessageSquare />Messages
        </button>
        {#if currentFiles.length}<button
            class={{ chosen: files }}
            onclick={() => (files = true)}
          >
            Files
          </button>{/if}
        {#if page === "#sales"}<button onclick={() => show("sales")}>
            Shared inbox
          </button>{/if}
        {#if page === "dm" && connected}<button onclick={() => show("job")}>
            My referrals
          </button>{/if}
      </div>
      {#if files && currentFiles.length}<section class="browse">
          {@render docs(currentFiles)}
        </section>
      {:else}
        {#key page}<div class="log" bind:this={log}>
            {#snippet divider(day?: number)}<div class="day">
                <b>{dayLabel(day)}</b>
              </div>{/snippet}
            {#snippet feed(list: Post[])}{#each list as post, i}
                {#if !i || post.day !== list[i - 1].day}{@render divider(
                    post.day,
                  )}{/if}
                {@render message(post)}
              {/each}{/snippet}
            {#if about}<p class="notes">
                {page === employee
                  ? "Your notes · Only visible to you"
                  : `${about.role} · ${about.city} · Joined ${about.joined}`}
              </p>{/if}
            {#if page === "general"}{@render feed(
                roomPosts.filter((m) => !store.sent.includes(m)),
              )}{:else if page === "dm"}{@render divider()}{/if}
            {#if page === "general" || page === "dm"}{@render children()}{/if}
            {#snippet message(post: Post)}
              <div class="post">
                {@render avatar(post.from, true)}
                <div class="copy">
                  <strong>{people[post.from]}</strong> <time>{post.time}</time>
                  <div class="body">{post.text}</div>
                </div>
              </div>
            {/snippet}
            {#if page === "general"}
              <details class="thread">
                <summary>
                  {#each new Set(thread.map((p) => p.from)) as name}{@render avatar(
                      name,
                    )}{/each}
                  {thread.length} replies
                  <time>Last reply at {thread.at(-1)?.time}</time>
                </summary>
                {#each thread as post}{@render message(post)}{/each}
              </details>
            {/if}
            {#if page === "general"}{#each store.sent.filter((m) => m.room === room) as post}{@render message(
                  post,
                )}{/each}{:else}{@render feed(roomPosts)}{/if}
          </div>{/key}
        {#if page === "dm"}
          {#if active.length > 1}<div class="switcher r">
              {#each active as a}<button onclick={() => show("dm", a.id)}>
                  {a.name} · {a.status}
                </button>{/each}
            </div>{/if}
          {#if connected && paused}<div class="notes">
              New introductions paused
            </div>{/if}
          {#if connected}{@render composerSlot()}{/if}
        {:else}
          <div class="write">
            <textarea
              bind:this={composer}
              aria-label={"Message " + title(page)}
              rows="2"
              maxlength="2000"
              placeholder={"Message " + title(page)}
              value={draft}
              oninput={(e) => write(e.currentTarget.value)}
              onkeydown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
                  e.preventDefault();
                  send();
                }
              }}></textarea>
            <div class="r tools">
              <button
                class={["end", { primary: !!draft.trim() }]}
                aria-label="Send message"
                disabled={!draft.trim()}
                onclick={send}
              >
                <Send />
              </button>
            </div>
          </div>
        {/if}
      {/if}
    {/if}
  </main>
</div>

<style>
  :global(#v) .workspace {
    height: calc(100dvh - 96px);
    min-height: 540px;
  }
  :global(#v) .workspace aside,
  .log,
  .browse {
    overflow: auto;
  }
  :global(#v) .workspace main {
    min-width: 0;
    overflow: hidden;
  }
  :global(#v) .searchbar button {
    justify-content: flex-start;
    min-height: 26px;
    padding: 0 3px;
  }
  :global(#v) .searchbar span button {
    width: 100%;
  }
  :global(#v) .dock button {
    flex-direction: column;
    gap: 1px;
    padding: 0 5px;
  }
  :global(#v) .dock button:hover,
  :global(#v) .searchbar button:hover {
    background: #ffffff20;
    color: white;
  }
  :global(#v) .dock .lit :global(svg) {
    background: #ffffff36;
  }
  :global(#v) .dock .profile {
    margin-top: auto;
  }
  :global(#v) .team button {
    width: auto;
    margin: 0 0 0 auto;
  }
  :global(#v) .entry[aria-expanded="false"] :global(svg) {
    transform: rotate(-90deg);
  }
  :global(#v) .entry {
    white-space: nowrap;
  }
  .entry small {
    color: #616061;
    font-weight: 400;
  }
  :global(#v) .entry:hover {
    background: #e9dfea;
  }
  :global(#v) .entry.active,
  :global(#v) .entry.active:hover {
    background: #803486;
    color: white;
  }
  :global(#v) .tabs button {
    border-radius: 0;
    padding: 0;
    height: 36px;
  }
  :global(#v) .tabs .chosen {
    color: #1d1c1d;
    font-weight: 700;
    border-bottom: 2px solid #611f69;
  }
  :global(#v) .tabs,
  :global(#v) header {
    flex: none;
  }
  :global(#v) .log {
    min-height: 0;
    flex: 1;
    padding-bottom: 12px;
    scrollbar-width: thin;
  }
  :global(#v) .workspace .post {
    padding-block: 7px;
  }
  :global(#v) .post:hover {
    background: #f8f8f8;
  }
  .body {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .notes,
  .browse {
    padding: 12px 22px;
  }
  :global(#v) .browse button {
    justify-content: start;
    width: 100%;
    margin: 4px 0;
    overflow-wrap: anywhere;
    text-align: left;
    min-height: 36px;
  }
  .browse input {
    padding: 10px;
    width: 100%;
    border: 1px solid #888;
    border-radius: 6px;
    font: inherit;
    margin-bottom: 10px;
  }
  details {
    max-width: 620px;
    padding: 14px 0;
    border-bottom: 1px solid #ddd;
  }
  summary {
    cursor: pointer;
    font-weight: 600;
  }
  .thread {
    margin-left: min(10%, 66px);
    padding: 0;
    border: none;
  }
  .thread summary {
    display: flex;
    gap: 6px;
    align-items: center;
    color: #1264a3;
    font-size: 14px;
    padding-block: 5px;
  }
  .thread summary:hover {
    text-decoration: underline;
  }
  :global(#v .sl) .write textarea {
    display: block;
    resize: none;
    width: 100%;
    background: white;
    color: #1d1c1d;
    padding: 10px 12px;
    border: 0;
    outline: none;
    margin: 0;
    min-height: 0;
  }
  :global(#v) .write:focus-within {
    border-color: #555;
  }
  :global(#v) .tools {
    padding: 0 7px 6px;
  }
  :global(#v) .tools button.primary {
    color: white;
  }
  :global(#v) .switcher {
    flex-wrap: wrap;
    border-top: 1px solid #ddd;
    padding: 8px 14px;
    font-size: 13px;
  }
  :global(#v) .switcher button {
    color: #1264a3;
  }
  :global(#v) .mobile {
    display: none;
  }
  @media (max-width: 810px) {
    :global(#v) .mobile {
      display: flex;
    }
    :global(#v) .workspace {
      height: calc(100dvh - 135px);
      min-height: 475px;
    }
  }
</style>
