<script lang="ts">
  import type { Snippet } from "svelte";
  import { clockTime } from "../../convex/time";
  import { team, type Employee } from "../../convex/team";
  import type { ViktorPost } from "./workspace";
  let {
    post,
    children,
  }: {
    post: Pick<ViktorPost, "at" | "body"> & Partial<ViktorPost>;
    children?: Snippet;
  } = $props();
</script>

<div class="post proactive">
  <img src="/bot.webp" alt="" />
  <div class="copy">
    <strong>Viktor</strong> <span class="tag">APP</span>
    <time>{clockTime(post.at)}</time>
    <div>{post.body}</div>
    {#if post.board}
      <table>
        <thead>
          <tr>
            {#each ["Referred by", "Intros", "Booked", "Pending", "Earned"] as name}
              <th scope="col">{name}</th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each post.board as row}
            <tr>
              <td>{team[row.employee as Employee] ?? row.employee}</td>
              <td>{row.sent}</td><td>{row.booked}</td>
              <td>${(row.booked - row.won) * 100}</td>
              <td><b>${row.won * 100}</b></td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
    {@render children?.()}
  </div>
</div>

<style>
  table {
    margin-top: 10px;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }
  th {
    font-size: 13px;
    font-weight: 400;
    color: var(--dim);
  }
  th,
  td {
    padding: 5px 0 5px 28px;
    text-align: right;
    border-bottom: 1px solid var(--line);
  }
  th:first-child,
  td:first-child {
    padding-left: 0;
    text-align: left;
  }
  @media (max-width: 500px) {
    th,
    td {
      padding-left: 14px;
    }
  }
</style>
