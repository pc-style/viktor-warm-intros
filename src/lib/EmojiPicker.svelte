<script module lang="ts">
  export const emoji: Record<string, string> = {
    "✅": "white_check_mark",
    "👀": "eyes",
    "🙌": "raised_hands",
    "👍": "+1",
    "❤️": "heart",
    "😂": "joy",
    "🎉": "tada",
    "🔥": "fire",
    "🙏": "pray",
    "👏": "clap",
    "💯": "100",
    "🚀": "rocket",
    "🙂": "slightly_smiling_face",
    "😅": "sweat_smile",
    "😍": "heart_eyes",
    "🤔": "thinking_face",
    "😎": "sunglasses",
    "🥳": "partying_face",
    "😭": "sob",
    "👋": "wave",
    "👌": "ok_hand",
    "✨": "sparkles",
    "☕": "coffee",
    "💸": "money_with_wings",
  };
</script>

<script lang="ts">
  let { pick }: { pick: (emoji: string) => void } = $props();
</script>

<div class="emoji">
  {#each Object.entries(emoji) as [symbol, name]}<button
      type="button"
      aria-label={name}
      title=":{name}:"
      onclick={() => pick(symbol)}
    >
      {symbol}
    </button>{/each}
</div>

<style>
  :global(#v .sl) .emoji {
    display: grid;
    grid-template-columns: repeat(8, 36px);
    padding: 0 8px;
  }
  :global(#v .sl) .emoji button {
    height: 36px;
    padding: 0;
    font-size: 22px;
  }
  :global(#v .sl) .emoji button:hover {
    background: #1d9bd11a;
  }
</style>
