<script module lang="ts">
  import { createContext } from "svelte";
  import {
    color,
    people,
    title,
    type Member,
    type Post,
  } from "./workspace";
  type Author = Member | "dm";
  type Reactions = Record<string, Member[]>;
  /** What a message needs from the conversation that shows it. */
  type Conversation = {
    reader: Member;
    reactions: (id: string) => Reactions | undefined;
    react: (id: string, reactions: Reactions) => void;
    replies: (id: string) => Post[];
    thread: (id: string) => void;
    unread: (id: string) => void;
    /** Undefined unless the reader wrote the message in this demo. */
    remove: (id: string) => (() => void) | undefined;
  };
  export const [conversation, setConversation] = createContext<Conversation>();
  // Slack’s markup, one level deep: `code`, *bold*, _italic_, ~strike~, links and mentions.
  const names = [...Object.values(people), "Viktor"].join("|");
  const markup = new RegExp(
    "(`[^`\\n]+`|(?<!\\w)(?:\\*[^*\\n]+\\*|_[^_\\n]+_|~[^~\\n]+~)(?!\\w)|https?://\\S+|@(?:" +
      names +
      "))",
  );
  // One tab stop per toolbar; arrow keys move inside it.
  export function rove(e: KeyboardEvent & { currentTarget: HTMLDivElement }) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const tools = [
      ...e.currentTarget.querySelectorAll<HTMLElement>(":scope > button"),
    ];
    tools[
      (tools.indexOf(e.target as HTMLElement) + step + tools.length) %
        tools.length
    ].focus();
  }
  export { avatar, text };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import {
    ChevronRight,
    EllipsisVertical,
    MessageSquareText,
    SmilePlus,
  } from "@lucide/svelte";
  import Popover from "./Popover.svelte";
  import EmojiPicker, { emoji } from "./EmojiPicker.svelte";
  import { dayLabel } from "./time.svelte";
  import { clockTime } from "../../convex/time";
  let {
    id,
    from,
    at,
    reactions: initial = {},
    compact = false,
    threaded = true,
    class: extra,
    children,
  }: {
    id: string;
    from: Author;
    at: number;
    reactions?: Reactions;
    /** Follows a message by the same person: no avatar or name. */
    compact?: boolean;
    threaded?: boolean;
    class?: string;
    children: Snippet;
  } = $props();
  const room = conversation(),
    time = $derived(clockTime(at));
  let body = $state<HTMLDivElement>();
  const reactions = $derived(room.reactions(id) ?? initial),
    replies = $derived(room.replies(id)),
    remove = $derived(room.remove(id)),
    faces = $derived([...new Set(replies.map((r) => r.from))].slice(0, 5));
  function react(symbol: string) {
    const current = reactions[symbol] ?? [];
    const next = {
      ...reactions,
      [symbol]: current.includes(room.reader)
        ? current.filter((p) => p !== room.reader)
        : [...current, room.reader],
    };
    if (!next[symbol].length) delete next[symbol];
    room.react(id, next);
  }
  const reacted = (who: Member[], symbol: string) =>
    new Intl.ListFormat("en").format(
      who.map((p) => (p === room.reader ? "You" : people[p])),
    ) + ` reacted with :${emoji[symbol]}:`;
</script>

{#snippet avatar(name: string, big = false)}
  {#if name === "dm" || name === "Nina"}<img
      class={{ face: big }}
      src={name === "dm" ? "/bot.webp" : "/nina.webp"}
      alt=""
    />{:else}<span
      class={big ? "portrait face" : "initial"}
      aria-hidden="true"
      style:background={color[name]}
    >
      {name[0]}
    </span>{/if}
{/snippet}
{#snippet text(value: string)}
  {#each value.split(/```\n?([^]+?)\n?```/) as block, i}
    {#if i % 2}<pre>{block}</pre>{:else}
      {#each block.split(/((?:^>.*\n?)+)/m) as part, q}
        {#if part.trim()}<div class={q % 2 ? "quoted" : "body"}>
            {#each (q % 2 ? part.replace(/^> ?/gm, "") : part)
              .trimEnd()
              .split(markup) as t, j}{#if j % 2 === 0}{t}{:else if t[0] === "`"}<code>
                  {t.slice(1, -1)}
                </code>{:else if t[0] === "*"}<b>
                  {t.slice(1, -1)}
                </b>{:else if t[0] === "_"}<i>
                  {t.slice(1, -1)}
                </i>{:else if t[0] === "~"}<s>
                  {t.slice(1, -1)}
                </s>{:else if t[0] === "@"}<span class="mention">
                  {t}
                </span>{:else}<a href={t} target="_blank" rel="noreferrer">
                  {t}
                </a>{/if}{/each}
          </div>{/if}
      {/each}
    {/if}
  {/each}
{/snippet}

<div class={["post", { compact }, extra]}>
  {#if compact}<time class="gutter">
      {time.split(" ")[0]}
    </time>{:else}{@render avatar(from, true)}{/if}
  <div class="copy">
    {#if !compact}<strong>{title(from)}</strong>
      {#if from === "dm"}<span class="tag">APP</span>{/if}
      <time data-tip="{dayLabel(at)} at {time}">{time}</time>{/if}
    <div bind:this={body}>{@render children()}</div>
    {#if Object.keys(reactions).length}<div class="reactions">
        {#each Object.entries(reactions) as [symbol, who] (symbol)}<button
            class={{ mine: who.includes(room.reader) }}
            aria-pressed={who.includes(room.reader)}
            aria-label="{symbol} {who.length}, {reacted(who, symbol)}"
            data-tip={reacted(who, symbol)}
            onclick={() => react(symbol)}
          >
            <span>{symbol}</span>{who.length}
          </button>{/each}
        <Popover aria-label="Add reaction">
          {#snippet trigger()}<SmilePlus />{/snippet}
          {#snippet content(close)}<EmojiPicker
              pick={(e) => {
                close();
                react(e);
              }}
            />{/snippet}
        </Popover>
      </div>{/if}
    {#if replies.length}
      {const last = $derived(replies.at(-1)!.at)}
      <button class="replies" onclick={() => room.thread(id)}>
        {#each faces as face}{@render avatar(face)}{/each}
        <b>{replies.length} {replies.length === 1 ? "reply" : "replies"}</b>
        <span class="last">
          Last reply {dayLabel(last).replace(/^(To|Yester)day/, (d) =>
            d.toLowerCase(),
          )} at {clockTime(last)}
        </span>
        <span class="view">View thread</span><ChevronRight />
      </button>{/if}
  </div>
  <div
    class="hover"
    role="toolbar"
    tabindex="-1"
    aria-label="Message actions"
    onkeydown={rove}
  >
    {#each ["✅", "👀", "🙌"] as symbol, i}<button
        class="quick"
        tabindex={i ? -1 : 0}
        aria-label="React with {emoji[symbol].replaceAll('_', ' ')}"
        data-tip=":{emoji[symbol]}:"
        onclick={() => react(symbol)}
      >
        {symbol}
      </button>{/each}
    <Popover tabindex={-1} aria-label="React" data-tip="Find another reaction">
      {#snippet trigger()}<SmilePlus /><span>React</span>{/snippet}
      {#snippet content(close)}<EmojiPicker
          pick={(e) => {
            close();
            react(e);
          }}
        />{/snippet}
    </Popover>
    {#if threaded}<button
        tabindex="-1"
        aria-label="Reply in thread"
        data-tip="Reply in thread"
        onclick={() => room.thread(id)}
      >
        <MessageSquareText /><span>Reply</span>
      </button>{/if}
    <Popover tabindex={-1} aria-label="More actions" data-tip="More actions">
      {#snippet trigger()}<EllipsisVertical />{/snippet}
      {#snippet content(close)}<div class="menu">
          {#if threaded}<button
              onclick={() => {
                close();
                room.unread(id);
              }}
            >
              Mark unread
            </button>{/if}
          <button
            onclick={() => {
              close();
              navigator.clipboard?.writeText(body?.innerText ?? "");
            }}
          >
            Copy message
          </button>
          {#if remove}<button
              class="danger"
              onclick={() => {
                close();
                remove();
              }}
            >
              Delete message
            </button>{/if}
        </div>{/snippet}
    </Popover>
  </div>
</div>

<style>
  :global(#v .sl) .post {
    position: relative;
    display: flex;
    gap: 8px;
    padding: 4px 20px;
  }
  :global(#v .sl) .post:hover,
  :global(#v .sl) .post:has(:popover-open) {
    background: #f8f8f8;
  }
  :global(#v .sl) .post > :global(.face) {
    width: 36px;
    height: 36px;
    margin-top: 4px;
    border-radius: 8px;
    font-weight: 400;
  }
  :global(#v .sl) .gutter {
    flex: 0 0 36px;
    text-align: right;
    line-height: 22px;
    visibility: hidden;
  }
  :global(#v .sl) .post:hover .gutter {
    visibility: visible;
  }
  :global(#v .sl) .copy {
    max-width: none;
  }
  :global(#v .sl) .copy > strong {
    font-weight: 900;
  }
  :global(#v .sl) .copy > time {
    margin-left: 4px;
  }
  :global(#v .sl) .tag {
    margin-left: 2px;
    padding: 1px 3px;
    border-radius: 2px;
    background: #1d1c1d21;
    color: #616061;
    font:
      700 10px/12px Lato,
      Lato Fallback,
      sans-serif;
    vertical-align: 1px;
  }
  :global(#v .sl) .body,
  :global(#v .sl) .post :global(.quoted) {
    white-space: pre-wrap;
  }
  :global(#v .sl) a {
    color: #1264a3;
    text-decoration: none;
  }
  :global(#v .sl) a:hover {
    text-decoration: underline;
  }
  :global(#v .sl) code,
  :global(#v .sl) pre {
    border: 1px solid #1d1c1d21;
    border-radius: 3px;
    background: #1d1c1d0a;
    font:
      12px/18px Monaco,
      Menlo,
      Consolas,
      "Liberation Mono",
      monospace;
  }
  :global(#v .sl) code {
    padding: 2px 3px 1px;
    color: #e01e5a;
  }
  :global(#v .sl) pre {
    margin: 4px 0;
    padding: 8px;
    border-radius: 4px;
    white-space: pre-wrap;
  }
  :global(#v .sl) .mention {
    padding: 0 2px 1px;
    border-radius: 3px;
    background: #1d9bd11a;
    color: #1264a3;
  }
  :global(#v .sl) .menu > .danger {
    color: #e01e5a;
  }
  :global(#v .sl) .reactions {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 6px 0 4px;
  }
  :global(#v .sl) .reactions > :global(button) {
    min-height: 24px;
    height: 24px;
    padding: 0 8px;
    gap: 4px;
    border: 1px solid transparent;
    border-radius: 12px;
    background: #1d1c1d0f;
    color: #1d1c1d;
    font-size: 12px;
    font-weight: 400;
  }
  :global(#v .sl) .reactions > :global(button:hover) {
    border-color: #1d1c1d80;
    background: #fff;
  }
  :global(#v .sl) .reactions .mine {
    border-color: #1264a3;
    background: #1d9bd11a;
    color: #1264a3;
    font-weight: 700;
  }
  :global(#v .sl) .reactions span {
    font-size: 15px;
  }
  :global(#v .sl) .replies {
    width: min(100%, 600px);
    min-height: 34px;
    margin: 2px 0 2px -5px;
    padding: 4px;
    gap: 4px;
    justify-content: flex-start;
    border: 1px solid transparent;
    border-radius: 8px;
    color: #616061;
    font-size: 13px;
    font-weight: 400;
    white-space: nowrap;
  }
  :global(#v .sl) .replies:hover {
    border-color: #1d1c1d21;
    background: #fff;
  }
  :global(#v .sl) .replies :global(img),
  :global(#v .sl) .replies :global(.initial) {
    width: 24px;
    height: 24px;
    border-radius: 6px;
    line-height: 24px;
  }
  :global(#v .sl) .replies b {
    margin: 0 4px;
    color: #1264a3;
  }
  :global(#v .sl) .replies:hover b {
    text-decoration: underline;
  }
  :global(#v .sl) .replies :global(svg) {
    margin-left: auto;
  }
  :global(#v .sl) .view,
  :global(#v .sl) .replies :global(svg),
  :global(#v .sl) .replies:hover .last {
    display: none;
  }
  :global(#v .sl) .replies:hover .view {
    display: inline;
  }
  :global(#v .sl) .replies:hover :global(svg) {
    display: block;
  }
  :global(#v .sl) .hover {
    position: absolute;
    z-index: 2;
    top: -17px;
    right: 12px;
    display: flex;
    padding: 3px;
    border: 1px solid #1d1c1d21;
    border-radius: 12px;
    background: #fff;
    box-shadow: 0 1px 3px #00000014;
    opacity: 0;
    pointer-events: none;
  }
  :global(#v .sl) .post:hover > .hover,
  :global(#v .sl) .hover:focus-within,
  :global(#v .sl) .hover:has(:global(:popover-open)) {
    opacity: 1;
    pointer-events: auto;
  }
  :global(#v .sl) .hover > :global(button) {
    min-width: 32px;
    min-height: 32px;
    padding: 0 6px;
    gap: 5px;
    border-radius: 8px;
    color: #454447;
    font-size: 13px;
    font-weight: 700;
  }
  :global(#v .sl) .hover > .quick {
    font-size: 16px;
    font-weight: 400;
  }
  :global(#v .sl) .hover > :global(button:hover) {
    background: #1d1c1d0f;
  }
  :global(#v .sl) .hover > :global(button svg) {
    width: 18px;
    height: 18px;
  }
  @media (max-width: 600px) {
    :global(#v .sl) .post {
      padding-inline: 13px;
    }
    :global(#v .sl) .hover span {
      display: none;
    }
  }
</style>
