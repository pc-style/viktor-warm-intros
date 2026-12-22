<script lang="ts">
  import { ArrowLeft, Check } from "@lucide/svelte";
  import type { FunctionReturnType } from "convex/server";
  import type { api } from "../../convex/_generated/api";
  import { team, employees, type Employee } from "../../convex/team";
  import { callTime, color } from "./workspace";
  import Typing from "./Typing.svelte";
  type Lead = FunctionReturnType<typeof api.intros.view>["contacts"][number];
  let {
    leads,
    selected = $bindable(),
    loading,
    busy,
    run,
    openProfile,
  }: {
    leads: Lead[];
    selected: string;
    loading: boolean;
    busy: boolean;
    run: (op: string, lead: Lead) => void;
    openProfile: (lead: Lead) => void;
  } = $props();
  const filters = ["All", "Booked", "Won"] as const;
  let filter = $state<(typeof filters)[number]>("All"),
    // Narrow screens show the list or the lead, never both.
    reading = $state(!!selected);
  const listed = $derived(
      leads.filter((c) => filter === "All" || c.stage === filter),
    ),
    lead = $derived(leads.find((c) => c.profile.id === selected));
  // Pick once. New activity reorders the list and must not swap the open lead.
  $effect(() => {
    // Someone can arrive here to read one lead, which isn't there until the list loads.
    if (lead || loading) return;
    reading = false;
    if (leads.length) selected = leads[0].profile.id;
  });
  const first = (c: Lead) => c.profile.name.split(" ")[0];
  const when = (ms: number) =>
    new Date(ms).toLocaleString(
      "en-US",
      new Date(ms).toDateString() === new Date().toDateString()
        ? { hour: "numeric", minute: "2-digit" }
        : { month: "short", day: "numeric" },
    );
  function steps(c: Lead) {
    const all = [
      { name: "Intro sent", at: c.history.at(0)?._creationTime },
      {
        name: "Replied",
        at: c.history.find((m) => m.incoming)?._creationTime,
      },
      { name: "Booked", at: c.bookedAt },
      { name: "Won", at: c.wonAt },
    ];
    return c.stage === "Closed"
      ? [...all.filter((s) => s.at), { name: c.blocked, at: undefined }]
      : all;
  }
  function waiting(c: Lead) {
    const who = c.profile.employee;
    if (c.blocked) return "";
    if (c.pending) return c.status;
    if (c.booked) return "";
    if (c.reminder) return `Waiting on ${who} for 4 hours`;
    if (c.choices.length) return `${who} is choosing a reply`;
    if (c.drafting) return `Viktor is drafting a reply for ${who}`;
    if (c.rejected) return `${who} rejected the drafts`;
    return c.linkSent ? "Has Sam’s booking link" : "";
  }
  function latest(c: Lead) {
    const last =
      (c.booked && c.history.findLast((m) => m.incoming)) || c.history.at(-1)!;
    if (c.reminder) return waiting(c);
    if (c.stage === "Booked" && c.callAt) return `Call ${callTime(c.callAt)}`;
    if (c.won) return c.paidAt ? "Bonus paid" : "Bonus payout pending";
    return `${last.incoming ? "" : `${c.profile.employee}: `}${last.body}`;
  }
  const openers = $derived(
    (["question", "example"] as const).map((variant) => {
      const sent = leads.filter((c) => c.variant === variant);
      return {
        name: variant === "question" ? "Question first" : "Example first",
        sent: sent.length,
        interested: sent.filter((c) => c.interested).length,
        booked: sent.filter((c) => c.booked).length,
      };
    }),
  );
  const referrers = $derived(
    employees.flatMap((name) => {
      const sent = leads.filter((c) => c.profile.employee === name);
      return sent.length
        ? {
            name: team[name],
            sent: sent.length,
            booked: sent.filter((c) => c.booked).length,
            bonus: sent.filter((c) => c.won).length * 100,
          }
        : [];
    }),
  );
</script>

<div class={["inbox", { reading }]}>
  <aside>
    <div class="r filters">
      {#each filters as name}<button
          class={{ on: filter === name }}
          aria-pressed={filter === name}
          onclick={() => (filter = name)}
        >
          {name}
        </button>{/each}
    </div>
    <div class="list">
      {#each listed as c (c._id)}<button
          class={{ on: c === lead }}
          aria-current={c === lead}
          data-tour={c === lead ? "inbox" : undefined}
          onclick={() => {
            selected = c.profile.id;
            reading = true;
          }}
        >
          <b>{c.profile.name}</b><time>{when(c.lastActivity)}</time>
          <span>{c.profile.company}, via {c.profile.employee}</span>
          <span class={["stage", c.stage]}>
            {c.stage === "Closed" ? c.blocked : c.stage}
          </span>
          <span class={["snippet", { due: c.reminder }]}>{latest(c)}</span>
          {#if c.profile.signal}<span class="snippet signal">
              {c.profile.signal}
            </span>{/if}
        </button>{:else}{#if !loading}<p>
            {leads.length
              ? `Nothing ${filter.toLowerCase()} yet.`
              : "No shared referrals yet. Sent intros show up here unless the employee keeps them private."}
          </p>{/if}{/each}
    </div>
    {#if leads.length}<details>
        <summary>Results by intro style and employee</summary>
        {#each openers as o}<div>
            {o.name}<span>
              {o.sent} sent, {o.interested} interested, {o.booked} booked
            </span>
          </div>{/each}
        {#each referrers as r}<div>
            {r.name}<span>
              {r.sent} shared, {r.booked} booked, ${r.bonus} bonus
            </span>
          </div>{/each}
      </details>{/if}
  </aside>
  <main>
    {#if lead}
      {const p = $derived(lead.profile)}
      {const employee = $derived(p.employee as Employee)}
      {const note = $derived(waiting(lead))}
      <header class="r">
        <button
          class="back"
          aria-label="All referrals"
          onclick={() => (reading = false)}
        >
          <ArrowLeft />
        </button>
        <div class="name">
          <h2>{p.name}</h2>
          <span>{p.role} at {p.company}</span>
        </div>
        <div class="r end">
          {#if lead.stage === "Booked"}<button
              class="primary"
              disabled={busy}
              onclick={() => run("won", lead)}
            >
              Mark as won
            </button>{/if}
          <button class="outline" onclick={() => openProfile(lead)}>
            LinkedIn profile
          </button>
        </div>
      </header>
      {#key lead._id}<div class="lead">
          <ol>
            {#each steps(lead) as s}<li
                class={{ done: s.at, closed: s.name === lead.blocked }}
              >
                {s.name}<time>{s.at ? when(s.at) : ""}</time>
              </li>{/each}
          </ol>
          <div class="columns">
            <div>
              {#if lead.callAt}<dl class="call" data-tour="inbox">
                  <dt>Demo call</dt>
                  <dd>{callTime(lead.callAt)}</dd>
                </dl>{/if}
              <section aria-label="Viktor’s summary" data-tour="inbox">
                <div class="r by">
                  <img src="/bot.webp" alt="" /><b>Viktor’s summary</b>
                  {#if lead.booked && !lead.briefed && !lead.briefing}<small>
                      Template · AI unavailable
                    </small>{/if}
                </div>
                {#if lead.briefing}<p class="writing" role="status">
                    Writing the handoff for Sam…
                  </p>
                {:else if lead.brief}<dl>
                    <dt>Who</dt>
                    <dd>{lead.brief.who}</dd>
                    <dt>Knows {employee}</dt>
                    <dd>{lead.brief.connection}</dd>
                    {#if lead.brief.cares}<dt>Cares about</dt>
                      <dd>{lead.brief.cares}</dd>{/if}
                    {#if lead.booked}<dt>Open with</dt>
                      <dd class="opener">{lead.brief.opener}</dd>{/if}
                  </dl>{/if}
              </section>
              <section aria-label="LinkedIn thread">
                <b>LinkedIn thread</b>
                {#each lead.history as m}<div class="message">
                    <b>{m.incoming ? p.name : team[employee]}</b>
                    <time>{when(m._creationTime)}</time>
                    <div>{m.body}</div>
                  </div>{/each}
                {#if lead.typing}<div class="message">
                    <Typing name={first(lead)} />
                  </div>{/if}
                {#if note}<div class="note">
                    {note}{#if lead.choices.length}<details>
                        <summary>Drafts</summary>
                        {#each lead.choices as t}<div>
                            {t.replace(lead.ending, "")}
                          </div>{/each}
                        {#if lead.ending}<div>
                            Each ends with:{lead.ending}
                          </div>{/if}
                      </details>{/if}
                  </div>{/if}
              </section>
            </div>
            <dl class="facts">
              <dt>Referred by</dt>
              <dd class="r">
                {#if employee === "Nina"}<img
                    src="/nina.webp"
                    alt=""
                  />{:else}<span
                    class="initial"
                    style:background={color[employee]}
                  >
                    {employee[0]}
                  </span>{/if}
                {team[employee]}
              </dd>
              {#if p.signal}<dt>Why {first(lead)}</dt>
                <dd>{p.signal}</dd>{/if}
              {#if lead.won || !lead.blocked}<dt>Referral bonus</dt>
                <dd>
                  {#if lead.paidAt}<span class="r paid">
                      <Check />$100 paid to {employee}
                    </span>
                  {:else if lead.won}$100 to {employee}, payout pending
                    <button
                      class="outline"
                      disabled={busy}
                      onclick={() => run("paid", lead)}
                    >
                      Mark as paid
                    </button>
                  {:else}$100 to {employee} if {p.company} becomes a customer{/if}
                </dd>{/if}
            </dl>
          </div>
        </div>{/key}
    {/if}
  </main>
</div>

<style>
  /* Fill what the top bar and guide leave, however tall they wrap. */
  :global(#v:has(.inbox)) {
    display: flex;
    flex-direction: column;
    height: max(100dvh, 560px);
  }
  :global(#v:has(.frame .inbox) .frame:not(.sl)) {
    flex: 1;
    min-height: 0;
  }
  .inbox {
    display: flex;
    flex: 1;
    min-width: 0;
    min-height: 0;
  }
  :global(#v) .inbox aside {
    width: 316px;
    padding: 0;
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--line);
  }
  .filters {
    min-height: 48px;
    padding: 0 8px;
    border-bottom: 1px solid var(--line);
  }
  :global(#v) .filters button {
    width: auto;
    justify-content: center;
    margin: 0;
    min-height: 28px;
    padding: 3px 10px;
    font-size: 13px;
    color: var(--dim);
  }
  :global(#v) .filters .on {
    color: var(--ink);
  }
  .list {
    flex: 1;
    overflow: auto;
    padding: 8px;
  }
  .list p {
    padding: 4px 10px;
    color: var(--dim);
    text-wrap: pretty;
  }
  :global(#v) .list button {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 1px 10px;
    padding: 10px;
    margin: 0 0 2px;
    font-size: 13px;
    color: var(--dim);
  }
  :global(#v) .list button:active {
    scale: 1;
  }
  .signal {
    color: #92929c;
  }
  .list b {
    font-size: 14px;
    color: var(--ink);
  }
  .list time,
  .stage {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .Booked,
  .due {
    color: var(--lilac);
  }
  .Won {
    color: var(--ink);
  }
  .snippet {
    grid-column: 1 / -1;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  aside > details {
    border-top: 1px solid var(--line);
    padding: 12px 18px;
    font-size: 13px;
  }
  summary {
    cursor: pointer;
    color: var(--dim);
  }
  aside > details div {
    margin-top: 8px;
  }
  aside > details span {
    display: block;
    color: var(--dim);
  }
  :global(#v) .inbox main {
    margin: 0;
    border: 0;
    border-radius: 0;
  }
  :global(#v) .inbox header {
    flex: none;
    padding-inline: 24px;
  }
  .name {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 10px;
    min-width: 0;
  }
  h2 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
  }
  .name span {
    color: var(--dim);
  }
  :global(#v) header .outline,
  :global(#v) .facts .outline {
    border: 1px solid #404045;
    white-space: nowrap;
  }
  :global(#v) header .primary {
    white-space: nowrap;
  }
  :global(#v) .back {
    display: none;
  }
  .lead {
    flex: 1;
    overflow: auto;
    padding: 18px 24px 40px;
  }
  ol {
    list-style: none;
    display: flex;
    margin: 0 0 26px;
    padding: 0;
    max-width: 1000px;
  }
  li {
    flex: 0 0 25%;
    border-top: 2px solid #3f3f46;
    padding-top: 8px;
    font-size: 13px;
    color: #8f8f99;
  }
  li time {
    display: block;
    min-height: 20px;
    font-variant-numeric: tabular-nums;
  }
  .done {
    color: var(--ink);
    border-color: var(--lilac);
  }
  .closed {
    color: var(--ink);
  }
  .columns {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 25%;
    column-gap: 40px;
    max-width: 1000px;
    line-height: 21px;
  }
  .by {
    margin-bottom: 12px;
  }
  :global(#v) .by img {
    border-radius: 50%;
  }
  .by small,
  .message time {
    color: var(--dim);
  }
  dl {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .columns div dl {
    display: grid;
    grid-template-columns: 96px 1fr;
    gap: 10px 16px;
    align-items: baseline;
  }
  dt {
    color: var(--dim);
    font-size: 13px;
  }
  dd {
    margin: 0;
    text-wrap: pretty;
  }
  .opener,
  .call dd {
    font-size: 16px;
    line-height: 24px;
  }
  .call {
    margin-bottom: 26px;
  }
  .writing {
    margin: 0;
    min-height: 180px;
    color: var(--dim);
  }
  section + section {
    margin-top: 26px;
    padding-top: 20px;
    border-top: 1px solid var(--line);
  }
  .message {
    margin-top: 14px;
    overflow-wrap: anywhere;
  }
  .message time {
    margin-left: 6px;
  }
  .message div {
    white-space: pre-wrap;
  }
  .note {
    margin-top: 18px;
    color: var(--lilac);
  }
  .note details {
    margin-top: 4px;
    font-size: 13px;
  }
  .note details div {
    margin-top: 6px;
    color: var(--dim);
  }
  .facts dt + dd {
    margin: 4px 0 20px;
  }
  :global(#v) .facts img {
    border-radius: 50%;
  }
  :global(#v) .facts .initial {
    border-radius: 50%;
    width: 24px;
    height: 24px;
    line-height: 24px;
  }
  .paid {
    gap: 6px;
  }
  :global(#v) .facts button {
    margin-top: 8px;
    font-size: 13px;
  }
  @media (max-width: 1080px) {
    .columns {
      grid-template-columns: 1fr;
      gap: 26px;
    }
    .facts {
      border-top: 1px solid var(--line);
      padding-top: 20px;
    }
    :global(#v) .inbox aside {
      width: 260px;
    }
  }
  @media (max-width: 810px) {
    :global(#v) .inbox aside {
      display: flex;
      width: 100%;
      border: 0;
    }
    :global(#v) .inbox main,
    :global(#v) .reading aside {
      display: none;
    }
    :global(#v) .reading main {
      display: flex;
    }
    :global(#v) .back {
      display: flex;
    }
    /* app.css hides header icons on phones. This button is only an icon. */
    :global(#v .frame:not(.sl)) .inbox .back :global(svg) {
      display: block;
    }
    :global(#v) .inbox header {
      gap: 8px;
      padding-inline: 8px 14px;
    }
    .lead {
      padding: 16px 14px 32px;
    }
    .columns {
      font-size: 16px;
      line-height: 23px;
    }
    .columns div dl {
      display: block;
    }
    section dd {
      margin: 2px 0 14px;
    }
  }
  @media (max-width: 500px) {
    :global(#v) .inbox header {
      flex-wrap: wrap;
      padding-bottom: 12px;
    }
    .name {
      flex: 1;
    }
    .end,
    :global(#v) .end button {
      flex: 1 0 auto;
    }
    .end {
      width: 100%;
      padding-left: 6px;
    }
  }
</style>
