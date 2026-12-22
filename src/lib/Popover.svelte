<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";
  let {
    trigger,
    content,
    ...rest
  }: {
    trigger: Snippet;
    content: Snippet<[() => void]>;
  } & HTMLButtonAttributes = $props();
  const id = $props.id();
  let open = $state(false),
    button = $state<HTMLButtonElement>(),
    panel = $state<HTMLDivElement>();
  // The top layer escapes the scrolling message list, so position by hand.
  function place() {
    if (!button || !panel) return;
    const from = button.getBoundingClientRect();
    const { width, height } = panel.getBoundingClientRect();
    const above = from.top - height - 6;
    panel.style.left =
      Math.max(8, Math.min(from.left, innerWidth - width - 8)) + "px";
    panel.style.top =
      (from.bottom + height + 14 < innerHeight || above < 8
        ? from.bottom + 6
        : above) + "px";
  }
</script>

<button type="button" popovertarget={id} bind:this={button} {...rest}>
  {@render trigger()}
</button>
<div
  {id}
  class={{ popover: true, open }}
  popover="auto"
  bind:this={panel}
  onbeforetoggle={(e) => (open ||= e.newState === "open")}
  ontoggle={(e) => {
    // Keep the content until it has closed, so focus can return to the button.
    if (e.newState === "open") place();
    else open = false;
  }}
>
  {#if open}{@render content(() => panel?.hidePopover())}{/if}
</div>

<style>
  :global(#v .sl) .popover {
    --focus: #1264a3;
    inset: auto;
    margin: 0;
    padding: 8px 0;
    border: 1px solid #1d1c1d21;
    border-radius: 8px;
    background: #fff;
    color: #1d1c1d;
    box-shadow: 0 4px 12px #0002;
    font-size: 15px;
    font-weight: 400;
    line-height: 28px;
  }
</style>
