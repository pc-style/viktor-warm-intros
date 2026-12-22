<script lang="ts">
  import { onMount } from "svelte";
  import { X } from "@lucide/svelte";
  import type { FunctionReturnType } from "convex/server";
  import type { api } from "../../convex/_generated/api";
  import { pages } from "../../convex/demoProfiles";
  type Contacts = NonNullable<
    FunctionReturnType<typeof api.intros.view>
  >["contacts"];
  let { contacts, close }: { contacts: Contacts; close: () => void } = $props();
  let dialog: HTMLDialogElement;
  onMount(() => {
    dialog.showModal();
    return () => dialog.close();
  });
  const leftOut = $derived(contacts.filter((c) => c.blocked && !c.revision));
  const picked = $derived(
    contacts
      .filter((c) => !leftOut.includes(c))
      .sort((a, b) => b.why.score - a.why.score),
  );
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="why-title"
  onclose={close}
  onclick={(e) => {
    if (e.target === dialog) dialog.close();
  }}
>
  <header>
    <h2 id="why-title">Why these people?</h2>
    <button aria-label="Close" onclick={() => dialog.close()}><X /></button>
  </header>
  <div class="body">
    {#each picked as c (c._id)}
      <section>
        <div class="who">
          {#if c.profile.details && pages[c.profile.id]?.photo}<img src="/{c.profile.id}.webp" alt="" />{/if}
          <div>
            <b>{c.profile.name}</b>
            <div class="dim">
              {c.profile.role} at {c.profile.company}{c.revision
                ? ` · ${c.status}`
                : ""}
            </div>
          </div>
          <div class="score">
            <b>{c.why.score}</b><span class="dim">/100</span>
          </div>
        </div>
        <dl>
          {#each c.why.factors as f}
            <dt>{f.label}</dt>
            <dd class="points">{f.points}<span class="dim">/{f.max}</span></dd>
            <dd class="detail">{f.detail}</dd>
          {/each}
        </dl>
      </section>
    {/each}
    {#if leftOut.length}
      <h3>Left out</h3>
      <ul>
        {#each leftOut as c (c._id)}
          <li><b>{c.profile.name}</b><span>{c.why.excluded}</span></li>
        {/each}
      </ul>
    {/if}
  </div>
</dialog>

<style>
  dialog {
    width: min(700px, calc(100vw - 24px));
    max-height: min(760px, calc(100dvh - 48px));
    padding: 0;
    border: 0;
    border-radius: 10px;
    background: white;
    color: #1d1c1d;
    color-scheme: light;
    font:
      15px/22px Lato,
      Lato Fallback,
      Instrument,
      Instrument Fallback,
      sans-serif;
    box-shadow: 0 18px 48px #0005;
    overscroll-behavior: contain;
  }
  dialog[open] {
    display: flex;
    flex-direction: column;
  }
  dialog::backdrop {
    background: #0008;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 16px 12px 24px;
  }
  h2 {
    margin: 0;
    font-size: 20px;
    line-height: 28px;
  }
  button {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: none;
    color: #616061;
    cursor: pointer;
  }
  button:hover {
    background: #f3f3f3;
    color: #1d1c1d;
  }
  button :global(svg) {
    width: 20px;
    height: 20px;
  }
  .body {
    overflow: auto;
    padding: 0 24px 24px;
  }
  section {
    padding: 14px 0;
    border-top: 1px solid #e7e7e7;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  img {
    width: 36px;
    height: 36px;
    border-radius: 6px;
    object-fit: cover;
  }
  .score {
    margin-left: auto;
    align-self: start;
  }
  .score b {
    font-size: 18px;
  }
  .dim,
  dt {
    color: #616061;
  }
  .who .dim,
  dl {
    font-size: 14px;
    line-height: 20px;
  }
  dl {
    display: grid;
    grid-template-columns: 82px 1fr auto;
    grid-auto-flow: dense;
    gap: 6px 12px;
    margin: 10px 0 0;
  }
  dt {
    grid-column: 1;
  }
  dd {
    margin: 0;
  }
  .detail {
    grid-column: 2;
    text-wrap: pretty;
  }
  .score,
  .points {
    grid-column: -2;
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }
  h3 {
    margin: 0;
    padding: 16px 0 6px;
    border-top: 1px solid #e7e7e7;
    font-size: 15px;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: grid;
    grid-template-columns: 130px 1fr;
    gap: 12px;
    padding: 4px 0;
    font-size: 14px;
    line-height: 20px;
  }
  @media (max-width: 520px) {
    dl {
      grid-template-columns: 1fr auto;
      row-gap: 0;
    }
    .detail {
      grid-column: 1 / -1;
      margin-bottom: 8px;
    }
    li {
      grid-template-columns: 100px 1fr;
    }
  }
</style>
