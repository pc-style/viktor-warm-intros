<script lang="ts">
  // TOPIC: Demo clock: the controls (fast-forward, 60x, skip button)
  // WHY: They change the shared clock on the server, so teammates and scheduled sends stay in step.
  import { onMount } from "svelte";
  import { FastForward } from "@lucide/svelte";
  import { clockTime, weekday } from "../../convex/time";
  import type { Timeline } from "./workspace";
  import { demo } from "./time.svelte";
  import { first, type Contact } from "./dm";
  let {
    timeline,
    typist,
    disabled,
    setSpeed,
    skip,
  }: {
    timeline: Timeline | null;
    /** Whoever is writing right now. The clock can't skip past them. */
    typist?: Contact;
    disabled: boolean;
    setSpeed: (speed: number) => void;
    skip: () => void;
  } = $props();
  onMount(() => {
    const timer = setInterval(demo.tick, 200);
    return () => clearInterval(timer);
  });
  const time = $derived(
    new Date(demo.now).toLocaleTimeString("en-US", { timeZone: "UTC" }),
  );
  const destination = $derived.by(() => {
    const next = timeline?.next;
    if (!next) return "";
    if (next.kind === "digest")
      return weekday(next.at) === weekday(demo.now)
        ? "morning"
        : weekday(next.at);
    return next.kind;
  });
</script>

<!-- Timers tick many times a second, so they stay silent inside any live region. -->
<div class="r demo-clock" role="group" aria-label="Demo time">
  <time role="timer" aria-live="off">
    {weekday(demo.now, "short")}
    {time}
  </time>
  {#if timeline}
    <div class="r speeds" role="group" aria-label="Demo speed">
      {#each [1, 60] as speed}
        <button
          class={{ on: timeline.clock.speed === speed }}
          aria-label="{speed}× speed"
          aria-pressed={timeline.clock.speed === speed}
          onclick={() => setSpeed(speed)}
        >
          {speed}×
        </button>
      {/each}
    </div>
    <button
      class="forward on"
      title={timeline.next &&
        `Move the demo clock to ${weekday(timeline.next.at)} ${clockTime(timeline.next.at)}`}
      disabled={disabled || !destination}
      onclick={skip}
    >
      {typist
        ? `${first(typist)} is typing…`
        : destination
          ? `Skip to ${destination}`
          : "Nothing left"}
      <FastForward />
    </button>
  {/if}
</div>

<style>
  :global(#v) .demo-clock {
    gap: 6px;
    margin-left: auto;
  }
  time {
    min-width: 108px;
    text-align: right;
    margin-right: 4px;
    font-variant-numeric: tabular-nums;
  }
  :global(#v) .demo-clock time {
    color: #fafafa;
    font-size: 13px;
  }
  .speeds {
    gap: 0;
  }
  .speeds button {
    min-width: 36px;
  }
  .forward {
    min-width: 146px;
  }
  @media (max-width: 700px) {
    /* Phones keep places, demo tools and the clock on a line each. */
    :global(#v) .demo-clock {
      order: 3;
      width: 100%;
    }
    /* The same small pill in a full-size target as the row above. */
    :global(#v) .demo-clock button {
      border-block: 6px solid transparent;
      border-radius: 14px;
      background-clip: padding-box;
    }
    .forward {
      margin-left: auto;
    }
  }
</style>
