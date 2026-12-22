<script lang="ts" module>
  const fresh = new Set<string>();
  // New text writes itself out the first time you see it. A revisit shows it whole.
  export const arrived = (id: string) => void fresh.add(id);
</script>

<script lang="ts">
  let { id, text }: { id: string; text: string } = $props();
  let count = $state(Infinity);
  // Every push replaces the view. Only different words may restart the effect.
  const key = $derived(id),
    length = $derived(text.length);
  $effect(() => {
    if (
      !fresh.delete(key) ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      count = Infinity;
      return;
    }
    const start = performance.now(),
      duration = Math.min(1500, length * 10);
    count = 0;
    let frame = requestAnimationFrame(function step(now) {
      count = Math.ceil((length * Math.max(0, now - start)) / duration);
      if (count < length) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  });
</script>

<!-- The unwritten part keeps its space, so nothing below moves. -->
{text.slice(0, count)}<span>{text.slice(count)}</span>

<style>
  span {
    opacity: 0;
  }
</style>
