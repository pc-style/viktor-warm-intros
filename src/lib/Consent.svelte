<script lang="ts">
  import { onMount } from "svelte";
  import {
    Check,
    Circle,
    Contact,
    LoaderCircle,
    Send,
    Unplug,
  } from "@lucide/svelte";
  import type { Contact as Row } from "./Guide.svelte";
  let {
    connected,
    contacts,
    connect,
    close,
  }: {
    connected: boolean;
    contacts: Row[];
    connect: () => Promise<void>;
    close: () => void;
  } = $props();
  let dialog: HTMLDialogElement;
  // How many lines are finished. Undefined until the employee says yes.
  let done = $state<number>();
  const next = $derived(contacts.find((c) => !c.blocked && !c.revision));
  const ruledOut = $derived(
    contacts.filter((c) => c.blocked && c.blocked !== "Skipped" && !c.revision)
      .length,
  );
  const lines = $derived([
    ["Connect", "Connected"],
    [
      "Check who you know",
      `Checked ${contacts.length} people, ruled out ${ruledOut}`,
    ],
    [
      "Pick who to start with",
      next ? `Starting with ${next.profile.name}` : "Nobody new to write to",
    ],
  ]);
  onMount(() => {
    dialog.showModal();
    return () => dialog.close();
  });
  const beat = () => new Promise((resolve) => setTimeout(resolve, 650));
  // The import is quick, so its real results are read out one at a time.
  async function allow() {
    done = 0;
    await Promise.all([connect(), beat()]);
    if (!connected) return dialog?.close();
    for (done = 1; done < lines.length; done++) await beat();
    await beat();
    dialog?.close();
  }
</script>

<dialog
  bind:this={dialog}
  class="sheet"
  aria-labelledby="consent"
  onclose={close}
>
  <img src="/bot.webp" alt="" />
  <div>
    <strong id="consent">Connect your pretend LinkedIn</strong>
    <div class="stack">
      <div class={{ gone: done !== undefined }}>
        <p>
          There’s nothing to sign in to. Here’s what you’d be saying yes to:
        </p>
        <ul>
          <li>
            <Contact />I read your connections’ profiles, when you last talked,
            and replies to your intros.
          </li>
          <li>
            <Send />I message one new person a day. You get 15 minutes to stop
            each one.
          </li>
          <li><Unplug />You can disconnect anytime in Viktor Job.</li>
        </ul>
        <div class="r">
          <button class="go" onclick={allow}>Allow</button>
          <button onclick={() => dialog.close()}>Not now</button>
        </div>
      </div>
      {#if done !== undefined}
        <div
          role="status"
          aria-atomic="false"
          tabindex="-1"
          {@attach (node) => node.focus()}
        >
          {#each lines as [doing, result], i}
            <p>
              {#if i < done}<Check />{result}
              {:else}{#if i === done}<LoaderCircle
                    class="spinner"
                  />{:else}<Circle />{/if}{doing}{/if}
            </p>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</dialog>

<style>
  .stack {
    display: grid;
  }
  .stack > * {
    grid-area: 1 / 1;
  }
  .gone {
    visibility: hidden;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li,
  :global(#v .sheet) [role="status"] p {
    display: flex;
    gap: 10px;
    margin: 0 0 10px;
  }
  .stack :global(svg) {
    margin-top: 3px;
    color: #616061;
  }
  [role="status"] {
    margin-top: 14px;
  }
  /* It only holds focus while there's nothing to press. */
  :global(#v .sheet) [role="status"]:focus-visible {
    outline: none;
  }
  [role="status"] :global(.lucide-check) {
    color: #007a5a;
  }
  [role="status"] :global(.lucide-circle) {
    opacity: 0.35;
  }
  .stack :global(.spinner) {
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      rotate: 1turn;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .stack :global(.spinner) {
      animation: none;
    }
  }
</style>
