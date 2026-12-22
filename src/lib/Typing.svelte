<script lang="ts">
  import { onMount } from "svelte";
  let {
    name,
    late,
    after = 8000,
  }: { name: string; late?: string; after?: number } = $props();
  let slow = $state(false);
  onMount(() => {
    const timer = setTimeout(() => (slow = true), after);
    return () => clearTimeout(timer);
  });
</script>

<div class="typing" role="status">
  <span aria-hidden="true"><i></i><i></i><i></i></span>
  {slow && late ? late : `${name} is typing…`}
</div>

<style>
  .typing {
    display: flex;
    align-items: center;
    gap: 7px;
    min-height: 20px;
    margin: 2px 0 8px;
    white-space: normal;
    color: var(--dim);
    font-size: 13px;
  }
  span {
    display: flex;
    gap: 3px;
    flex: none;
  }
  i {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentColor;
    animation: wave 1.2s infinite ease-in-out;
  }
  i:nth-child(2) {
    animation-delay: 0.15s;
  }
  i:nth-child(3) {
    animation-delay: 0.3s;
  }
  @keyframes wave {
    0%,
    60%,
    100% {
      opacity: 0.35;
    }
    30% {
      opacity: 1;
      transform: translateY(-2px);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    i {
      animation: none;
    }
  }
</style>
