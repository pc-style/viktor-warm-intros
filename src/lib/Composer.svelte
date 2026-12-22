<script lang="ts">
  import { onMount, tick } from "svelte";
  import {
    AtSign,
    Bold,
    CaseSensitive,
    Code,
    Italic,
    Link,
    List,
    ListOrdered,
    SendHorizontal,
    Smile,
    SquareCode,
    Strikethrough,
    TextQuote,
  } from "@lucide/svelte";
  import Popover from "./Popover.svelte";
  import EmojiPicker from "./EmojiPicker.svelte";
  import { avatar, rove } from "./Message.svelte";
  import { people } from "./workspace";
  let {
    value = $bindable(""),
    input = $bindable(),
    also = $bindable(false),
    label,
    placeholder = label,
    sendLabel = "Send message",
    maxlength = 2000,
    disabled = false,
    typing = "",
    channel = "",
    send,
  }: {
    value?: string;
    input?: HTMLTextAreaElement;
    /** Thread replies only: whether to post to `channel` as well. */
    also?: boolean;
    label: string;
    placeholder?: string;
    sendLabel?: string;
    maxlength?: number;
    disabled?: boolean;
    /** Name of whoever is typing in this conversation. */
    typing?: string;
    channel?: string;
    send: () => void;
  } = $props();
  let formatting = $state(true),
    open = $state(false);
  onMount(() => {
    formatting = innerWidth > 700;
  });
  const ready = $derived(!!value.trim() && !disabled);
  type Tool = {
    name: string;
    icon: typeof Bold;
    key?: string;
    wrap?: string;
    line?: string;
  };
  const tools: (Tool | null)[] = [
    { name: "Bold", icon: Bold, key: "b", wrap: "*" },
    { name: "Italic", icon: Italic, key: "i", wrap: "_" },
    { name: "Strikethrough", icon: Strikethrough, wrap: "~" },
    null,
    { name: "Link", icon: Link, line: "https://" },
    { name: "Ordered list", icon: ListOrdered, line: "1. " },
    { name: "Bulleted list", icon: List, line: "• " },
    null,
    { name: "Blockquote", icon: TextQuote, line: "> " },
    { name: "Code", icon: Code, wrap: "`" },
    { name: "Code block", icon: SquareCode, wrap: "```" },
  ];
  /** Put text around the selection, or at the cursor when nothing is selected. */
  async function insert(before: string, after = "") {
    if (!input) return;
    const { selectionStart: a, selectionEnd: b } = input;
    const next =
      value.slice(0, a) + before + value.slice(a, b) + after + value.slice(b);
    if (next.length > maxlength) return;
    value = next;
    await tick();
    input.focus();
    input.setSelectionRange(a + before.length, b + before.length);
  }
  function apply(tool: Tool) {
    if (tool.wrap) insert(tool.wrap, tool.wrap);
    else if (tool.line === "https://") insert(tool.line);
    else if (tool.line) {
      const start = input?.selectionStart ?? 0;
      insert((start && value[start - 1] !== "\n" ? "\n" : "") + tool.line);
    }
  }
</script>

<form
  class={["write", { open }]}
  onfocusin={() => (open = true)}
  onfocusout={({ currentTarget }) =>
    // Shrinking right away would move what a finger is still pressing.
    setTimeout(() => (open = currentTarget.matches(":focus-within")), 300)}
  onsubmit={(e) => {
    e.preventDefault();
    if (ready) send();
  }}
>
  {#if formatting}<div
      class="format"
      role="toolbar"
      tabindex="-1"
      aria-label="Formatting"
      onkeydown={rove}
    >
      {#each tools as tool, i}{#if tool}<button
            type="button"
            tabindex={i ? -1 : 0}
            aria-label={tool.name}
            data-tip={tool.name}
            onmousedown={(e) => e.preventDefault()}
            onclick={() => apply(tool)}
          >
            <tool.icon />
          </button>{:else}<span class="rule"></span>{/if}{/each}
    </div>{/if}
  <textarea
    bind:this={input}
    bind:value
    aria-label={label}
    {placeholder}
    {maxlength}
    rows="1"
    onkeydown={(e) => {
      if (e.isComposing) return;
      const tool =
        (e.metaKey || e.ctrlKey) && tools.find((t) => t?.key === e.key);
      if (tool) {
        e.preventDefault();
        apply(tool);
      } else if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (ready) send();
      }
    }}></textarea>
  {#if channel}<label class="also">
      <input type="checkbox" bind:checked={also} />Also send to
      <b>{channel}</b>
    </label>{/if}
  <div class="tools">
    <button
      type="button"
      class={{ shown: formatting }}
      aria-pressed={formatting}
      aria-label="Formatting"
      data-tip={formatting ? "Hide formatting" : "Show formatting"}
      onclick={() => (formatting = !formatting)}
    >
      <CaseSensitive />
    </button>
    <Popover aria-label="Emoji" data-tip="Emoji">
      {#snippet trigger()}<Smile />{/snippet}
      {#snippet content(close)}<EmojiPicker
          pick={(e) => {
            close();
            insert(e);
          }}
        />{/snippet}
    </Popover>
    <Popover aria-label="Mention someone" data-tip="Mention someone">
      {#snippet trigger()}<AtSign />{/snippet}
      {#snippet content(close)}<div class="menu">
          {#each Object.entries(people) as [key, name]}<button
              type="button"
              onclick={() => {
                close();
                insert(`@${name} `);
              }}
            >
              {@render avatar(key)}{name}
            </button>{/each}
        </div>{/snippet}
    </Popover>
    <button
      class={["send", { ready }]}
      aria-label={sendLabel}
      disabled={!ready}
    >
      <SendHorizontal />
    </button>
  </div>
</form>
<div class="status">
  <span aria-live="polite">
    {#if typing}<span class="dots"><i></i><i></i><i></i></span><b>{typing}</b> is
      typing{/if}
  </span>
  {#if value.includes("\n") || value.length > 60}<span class="newline">
      <b>Shift + Return</b> to add a new line
    </span>{/if}
</div>

<style>
  :global(#v .sl) .write {
    flex: none;
    margin: 0 20px;
    border: 1px solid #1d1c1d4d;
    border-radius: 8px;
    background: #fff;
    color: #1d1c1d;
    overflow: visible;
  }
  :global(#v .sl) .write:focus-within {
    border-color: #1d1c1d80;
    box-shadow: 0 1px 3px #00000014;
  }
  :global(#v .sl) .format,
  :global(#v .sl) .tools {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px;
  }
  :global(#v .sl) .format {
    height: 38px;
    border-radius: 7px 7px 0 0;
    background: #f8f8f8;
  }
  :global(#v .sl) .write:not(:focus-within) .format > * {
    opacity: 0.4;
  }
  :global(#v .sl) .tools {
    gap: 4px;
    padding: 4px 6px 6px;
  }
  :global(#v .sl) .write :global(button) {
    width: 28px;
    min-height: 28px;
    height: 28px;
    padding: 0;
    border-radius: 4px;
    color: #454447;
  }
  :global(#v .sl) .write :global(.menu button) {
    width: 100%;
    padding: 0 16px;
  }
  :global(#v .sl) .write :global(.emoji button) {
    width: 36px;
    height: 36px;
  }
  :global(#v .sl) .write :global(button svg) {
    width: 18px;
    height: 18px;
  }
  :global(#v .sl) .write :global(button:hover) {
    background: #1d1c1d14;
  }
  :global(#v .sl) .shown {
    background: linear-gradient(#454447, #454447) 50% calc(100% - 5px) / 18px
      1.5px no-repeat;
  }
  :global(#v .sl) .rule {
    width: 1px;
    height: 20px;
    margin: 0 4px;
    background: #1d1c1d21;
  }
  :global(#v .sl) .write textarea {
    display: block;
    width: 100%;
    min-height: 38px;
    max-height: 40vh;
    margin: 0;
    padding: 8px 12px;
    border: 0;
    outline: 0;
    background: none;
    color: #1d1c1d;
    font-size: 15px;
    line-height: 22px;
    resize: none;
    field-sizing: content;
  }
  :global(#v .sl) textarea::placeholder {
    color: #1d1c1db3;
  }
  :global(#v .sl) .also {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 2px 12px 4px;
    color: #616061;
    font-size: 13px;
  }
  :global(#v .sl) .also input {
    width: 16px;
    height: 16px;
    margin: 0 4px 0 0;
    accent-color: #1264a3;
  }
  :global(#v .sl) .write .send {
    width: 32px;
    margin-left: auto;
    color: #1d1c1d4d;
    opacity: 1;
  }
  :global(#v .sl) .write .send :global(svg) {
    width: 16px;
    height: 16px;
    fill: currentColor;
  }
  :global(#v .sl) .write .ready {
    background: #007a5a;
    color: #fff;
  }
  :global(#v .sl) .write .ready:hover {
    background: #148567;
  }
  :global(#v .sl) .status {
    flex: none;
    display: flex;
    justify-content: space-between;
    height: 24px;
    padding: 0 20px;
    color: #616061;
    font-size: 12px;
    line-height: 24px;
  }
  :global(#v .sl) .newline {
    margin-left: auto;
  }
  :global(#v .sl) .dots {
    display: inline-flex;
    gap: 3px;
    margin-right: 6px;
  }
  :global(#v .sl) .dots i {
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: currentColor;
    animation: typing 1.2s infinite;
  }
  :global(#v .sl) .dots i:nth-child(2) {
    animation-delay: 0.15s;
  }
  :global(#v .sl) .dots i:nth-child(3) {
    animation-delay: 0.3s;
  }
  @keyframes typing {
    0%,
    60%,
    100% {
      opacity: 0.3;
    }
    30% {
      opacity: 1;
      transform: translateY(-2px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    :global(#v .sl) .dots i {
      animation: none;
    }
  }
  @media (max-width: 700px) {
    :global(#v .sl) .write {
      margin-inline: 10px;
    }
    /* One line until someone taps it, so the conversation keeps the space. */
    :global(#v .sl) .write:not(.open) {
      display: flex;
      align-items: flex-end;
    }
    :global(#v .sl) .write:not(.open) :is(.format, .also),
    :global(#v .sl) .write:not(.open) .tools > :global(:not(.send)) {
      display: none;
    }
    :global(#v .sl) .write:not(.open) .tools {
      padding: 0;
    }
    :global(#v .sl) .write textarea {
      flex: 1;
      min-width: 0;
      max-height: 113px;
    }
  }
</style>
