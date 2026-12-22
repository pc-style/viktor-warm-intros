<script lang="ts">
  import { day } from "../../convex/time";
  import { dayLabel } from "./time.svelte";
  let { at, after }: { at: number; after?: number } = $props();
</script>

{#if after === undefined || Math.floor(at / day) !== Math.floor(after / day)}
  <div class="day"><b>{dayLabel(at)}</b></div>
{/if}
