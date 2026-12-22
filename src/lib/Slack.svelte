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
    log = $state<HTMLDivElement>(),
    sidebar = $state<HTMLElement>();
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
  const thread = posts.filter((p) => p.room === "general");
  const roomPosts = $derived(all.filter((m) => m.room === room));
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
  // Phones have no sidebar, so Home lists the conversations there.
  function home() {
    if (sidebar?.offsetParent) show("general");
    else open("Home");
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
</script>

<svelte:window
  onkeydown={(e) => {
    if (document.querySelector("dialog[open]")) return;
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
      aria-hidden="true"
      style:background={color[name]}
    >
      {name[0]}
    </span>{/if}
{/snippet}
{#snippet entry(r: string)}
  <button
    class={["r entry", { active: page === r && !panel }]}
    aria-current={page === r && !panel}
    onclick={() => show(r)}
  >
    {#if channels.includes(r)}<Hash />{title(r).slice(1)}{:else}{@render avatar(
        r,
      )}{title(r)}{r === employee ? " (you)" : ""}{/if}
    {#if store.stars.includes(employee + "-" + roomKey(r, employee))}<Star
        size={13}
        fill="currentColor"
        role="img"
        aria-label="Starred"
      />{/if}
  </button>
{/snippet}
{#snippet docs(list: typeof documents)}
  {#each list as doc}<details>
      <summary><FileText size={17} /> {doc.name}</summary>
      <p>{doc.body}</p>
    </details>{/each}
{/snippet}
<div class="r searchbar" role="navigation" aria-label="History and search">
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
<div class={["workspace", { browsing: panel }]}>
  <div class="dock" role="navigation" aria-label="Workspace">
    <img src="/bot.webp" alt="Viktor" />
    {#each nav as n}<button
        class={{ lit: n.label === (panel || "Home") }}
        aria-current={n.label === (panel || "Home")}
        onclick={() => (n.label === "Home" ? home() : open(n.label))}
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
  <aside bind:this={sidebar} aria-label="Channels and direct messages">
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
    {#if dmsOpen}{#each directory as p}{@render entry(p)}{/each}{/if}
    <hr />
    <div class="r entry">Apps</div>
    {@render entry("dm")}
  </aside>
  <main tabindex="-1">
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
        </button>
        <button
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
        {#if !channels.includes(page)}{@render avatar(page)}{/if}
        <h1>
          {title(page)}
        </h1>
        <button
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
            Sam Lee posted in #general · Warm intros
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
          {#if panel !== "DMs"}{#each channels as ch}{@render entry(ch)}{/each}
            <hr />{/if}
          {#each directory as p}{@render entry(p)}{/each}{@render entry("dm")}
          {#if panel !== "DMs"}<hr />
            {#each panel === "Home" ? ["Drafts & sent"] : ["Files", "Activity", "Drafts & sent"] as name}<button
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
          <MessageSquare />Messages
        </button>
        {#if currentFiles.length}<button
            class={{ chosen: files }}
            aria-current={files}
            onclick={() => (files = true)}
          >
            Files
          </button>{/if}
        {#if page === "#sales"}<button onclick={() => show("sales")}>
            Sales inbox
          </button>{/if}
        {#if page === "dm" && connected}<button onclick={() => show("job")}>
            My referrals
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
            role="log"
            aria-label="Messages in {title(page)}"
            aria-relevant="additions"
            tabindex="0"
          >
            <div class="day"><b>Today</b></div>
            {#if page === "general" || page === "dm"}{@render children()}{/if}
            {#if page === employee}<p class="notes">
                Your notes · Only visible to you
              </p>{/if}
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
                  {#each thread as post}{@render avatar(
                      post.from,
                      false,
                    )}{/each}
                  {thread.length} replies
                  <time>Last reply at {thread.at(-1)?.time}</time>
                </summary>
                {#each thread as post}{@render message(post)}{/each}
              </details>
            {/if}
            {#each page === "general" ? store.sent.filter((m) => m.room === room) : roomPosts as post}
              {@render message(post)}
            {/each}
          </div>{/key}
        {#if page === "dm"}
          {#if activity.length > 1}<div class="switcher r">
              {#each activity as a}<button onclick={() => show("dm", a.id)}>
                  {a.name} · {a.status}
                </button>{/each}
            </div>{/if}
          {#if connected && paused}<div class="notes">
              New intros are paused.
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
    flex: 1;
    min-height: 0;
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
  @media (max-width: 700px) {
    :global(#v) .mobile {
      display: flex;
    }
    :global(#v) .workspace {
      flex-direction: column;
    }
    :global(#v) .workspace main {
      order: -1;
    }
    /* Like Slack on a phone: tabs under the lists, conversations full screen. */
    :global(#v) .dock {
      display: none;
    }
    :global(#v) .browsing .dock {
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
    :global(#v) .dock > img {
      display: none;
    }
    :global(#v) .dock button,
    :global(#v) .dock .profile {
      flex: 1;
      margin: 0;
    }
    :global(#v) .dock button:hover {
      background: none;
      color: inherit;
    }
    :global(#v) .dock .lit,
    :global(#v) .dock .lit:hover {
      color: #611f69;
    }
    :global(#v) .dock .lit :global(svg) {
      background: #f1ebf2;
    }
    :global(#v) .dock :global(svg) {
      width: 40px;
      height: 30px;
      padding: 5px;
    }
    :global(#v) .dock .profile::after {
      display: none;
    }
    .notes,
    .browse {
      padding: 8px 12px;
    }
    /* One line until there is more to say, so the conversation keeps the space. */
    :global(#v) .write {
      display: flex;
      align-items: flex-end;
    }
    :global(#v .sl) .write textarea {
      field-sizing: content;
      max-height: 113px;
    }
    @supports not (field-sizing: content) {
      :global(#v .sl) .write textarea {
        height: 44px;
      }
    }
    :global(#v) .write .tools {
      padding: 0;
    }
    :global(#v) .switcher {
      flex-wrap: nowrap;
      overflow-x: auto;
      padding: 0 4px;
      white-space: nowrap;
    }
  }
</style>
