<script lang="ts">
  import "../app.css";
  let { data } = $props();
  const outcomes = {
    ok: "answered",
    fallback: "draft rejected",
    limited: "limited",
    error: "failed",
  };
  const kinds = Object.keys(outcomes) as (keyof typeof outcomes)[];
  const count = (kind: keyof typeof outcomes) => data.totals?.[kind] ?? 0;
  const calls = $derived(kinds.reduce((sum, kind) => sum + count(kind), 0));
  // Every call that gave the visitor something other than the model's text.
  const fallback = $derived(
    calls ? `${((1 - count("ok") / calls) * 100).toFixed(1)}%` : "–",
  );
  const before = (kind: keyof typeof outcomes) =>
    kinds.slice(0, kinds.indexOf(kind)).reduce((sum, k) => sum + count(k), 0);
  const spend = $derived((data.totals?.nanoUSD ?? 0) / 1e9);
  const usd = $derived(
    spend.toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: spend && spend < 1 ? 4 : 2,
    }),
  );
  const duration = (ms: number | null) =>
    ms === null
      ? "–"
      : ms < 1000
        ? `${Math.round(ms)} ms`
        : `${(ms / 1000).toFixed(1)} s`;
  const time = (at: number | Date) =>
    new Date(at).toLocaleString("en-GB", {
      timeZone: "UTC",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
</script>

<svelte:head>
  <title>AI usage · Viktor</title>
  <meta name="robots" content="noindex,nofollow" />
</svelte:head>

<main>
  <header>
    <h1>AI usage today</h1>
    <time datetime={data.now.toISOString()}>{time(data.now)} UTC</time>
  </header>

  <p class="spend">{usd} <span>estimated</span></p>
  <p class="facts">
    <span>
      <b>{calls.toLocaleString("en-US")}</b>
      {calls === 1 ? "call" : "calls"}
    </span>
    <span><b>{fallback}</b> fallback rate</span>
    <span><b>{duration(data.p50)}</b> p50</span>
    <span><b>{duration(data.p95)}</b> p95</span>
    {#if data.sampled}<span>latency from the latest 5,000 calls</span>{/if}
  </p>

  <svg
    viewBox="0 0 {calls || 1} 1"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <rect class="track" width={calls || 1} height="1" />
    {#each kinds as kind (kind)}
      <rect class={kind} x={before(kind)} width={count(kind)} height="1" />
    {/each}
  </svg>
  <ul class="legend">
    {#each kinds as kind (kind)}
      <li>
        <i class={kind}></i><b>{count(kind).toLocaleString("en-US")}</b>
        {outcomes[kind]}
      </li>
    {/each}
  </ul>

  <h2>Recent failures</h2>
  {#if data.failures.length}
    <table>
      <thead>
        <tr>
          <th>UTC</th><th>Feature</th><th>Outcome</th><th>Reason</th><th>
            Latency
          </th><th>Session</th>
        </tr>
      </thead>
      <tbody>
        {#each data.failures as call (call._id)}
          <tr>
            <td>{time(call._creationTime)}</td>
            <td><b>{call.feature}</b></td>
            <td><i class={call.outcome}></i>{outcomes[call.outcome]}</td>
            <td>{call.reason ?? "–"}</td>
            <td>{duration(call.latencyMs)}</td>
            <td>{call.session.slice(0, 8)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p class="empty">None recorded.</p>
  {/if}
</main>

<style>
  :global(body) {
    background: #111113;
  }
  main {
    max-width: 760px;
    margin: 0 auto;
    padding: 56px 24px 80px;
    color: #a1a1aa;
    font:
      14px/20px -apple-system,
      BlinkMacSystemFont,
      Instrument,
      Instrument Fallback,
      system-ui,
      sans-serif;
    font-variant-numeric: tabular-nums;
    -webkit-font-smoothing: antialiased;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  h1,
  h2 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: #fafafa;
  }
  p {
    margin: 0;
  }
  b {
    font-weight: 600;
    color: #fafafa;
  }
  .spend {
    margin-top: 36px;
    font-size: 56px;
    line-height: 60px;
    font-weight: 600;
    letter-spacing: -0.03em;
    color: #fafafa;
  }
  .spend span {
    font-size: 14px;
    font-weight: 400;
    letter-spacing: 0;
    color: #a1a1aa;
  }
  .facts,
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 24px;
  }
  .facts {
    margin-top: 16px;
  }
  svg {
    display: block;
    width: 100%;
    height: 10px;
    margin-top: 36px;
    border-radius: 3px;
  }
  .legend {
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
  }
  i {
    display: inline-block;
    width: 8px;
    height: 8px;
    margin-right: 8px;
    border-radius: 2px;
  }
  .track {
    fill: #27272a;
  }
  .ok {
    fill: #d1c2f4;
    background: #d1c2f4;
  }
  .fallback {
    fill: #f0b46c;
    background: #f0b46c;
  }
  .limited {
    fill: #71717a;
    background: #71717a;
  }
  .error {
    fill: #f0716c;
    background: #f0716c;
  }
  h2 {
    margin-top: 56px;
  }
  table {
    width: 100%;
    margin-top: 8px;
    border-collapse: collapse;
  }
  th,
  td {
    padding: 9px 16px 9px 0;
    border-bottom: 1px solid #27272a;
    text-align: left;
    white-space: nowrap;
  }
  th {
    font-size: 12px;
    font-weight: 400;
  }
  th:nth-child(5),
  td:nth-child(5) {
    text-align: right;
  }
  th:last-child,
  td:last-child {
    padding-right: 0;
    text-align: right;
  }
  .empty {
    margin-top: 12px;
  }
  @media (max-width: 600px) {
    main {
      padding: 28px 16px 56px;
    }
    table {
      font-size: 13px;
    }
    th:nth-child(n + 5),
    td:nth-child(n + 5) {
      display: none;
    }
    th,
    td {
      padding-right: 10px;
    }
    td:nth-child(4) {
      padding-right: 0;
      white-space: normal;
      overflow-wrap: anywhere;
    }
  }
</style>
