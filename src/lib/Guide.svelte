<script module lang="ts">
  import type { FunctionReturnType } from "convex/server";
  import type { api } from "../../convex/_generated/api";
  export type Contact = NonNullable<
    FunctionReturnType<typeof api.intros.view>
  >["contacts"][number];
  type Scene = {
    connected: boolean;
    page: string;
    paused: boolean;
    contact?: Contact;
    seen: string;
  };
  // The stop comes from the demo itself, so skipping, wandering off or a reply
  // arriving on its own never leaves the tour behind.
  export function locate({ connected, page, paused, contact: c, seen }: Scene) {
    if (page === "sales") return c?.booked ? "inbox" : "early";
    if (!connected)
      return page === "general" || page === "dm" ? "connect" : "general";
    if (["chat", "job", "settings", "activity"].includes(page)) return page;
    if (page !== "dm") return "dm";
    if (!c || c.blocked) return "over";
    if (c.pending || c.drafting) return;
    if (c.booked) return "handoff";
    if (c.typing) return;
    if (!c.revision) {
      if (paused) return "paused";
      if (c.due) return seen === c._id ? "veto" : "preview";
      return;
    }
    if (c.choices.length) return "approve";
    if (c.history.at(-1)?.incoming) return;
    if (c.linkSent) return "book";
    return c.revision === 1 && c.profile.id === "ben" ? "quiet" : "wait";
  }
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import { fade } from "svelte/transition";
  import { RotateCcw } from "@lucide/svelte";
  import { team, employees, type Employee } from "../../convex/team";
  let {
    employee,
    page,
    connected,
    paused,
    busy,
    hold,
    contact,
    hurry,
    run,
    show,
    switchEmployee,
  }: {
    employee: Employee;
    page: string;
    connected: boolean;
    paused: boolean;
    busy: boolean;
    hold: boolean;
    contact?: Contact;
    /** Moves the clock to their reply. Undefined when none is coming. */
    hurry?: () => Promise<void>;
    run: (op: string, c?: Contact, text?: string) => Promise<void>;
    show: (page: string, id?: string) => Promise<void>;
    switchEmployee: (e: Employee) => Promise<void>;
  } = $props();
  type Card = {
    at: string;
    n?: number;
    text: string;
    press?: string;
    go?: [string, () => unknown];
  };
  const video =
    "https://github.com/pc-style/viktor-warm-intros/blob/main/demo/Warm-Intros.mp4";
  let welcome: HTMLDialogElement, pill: HTMLButtonElement;
  let on = $state(false),
    ended = $state(false),
    seen = $state(""),
    gliding = $state(false),
    moved = false;
  let box = $state<{ x: number; y: number; w: number; h: number }>();
  let vw = $state(0),
    vh = $state(0),
    w = $state(0),
    h = $state(0);
  const other = $derived(
    employees[(employees.indexOf(employee) + 1) % employees.length],
  );
  const stop = $derived(
    !on || hold || (busy && !connected)
      ? undefined
      : ended
        ? "end"
        : locate({ connected, page, paused, contact, seen }),
  );
  const card = $derived.by((): Card | undefined => {
    const c = contact,
      first = c?.profile.name.split(" ")[0];
    switch (stop) {
      case "connect":
        return {
          at: "connect",
          n: 1,
          text: "Sam wants intros to people you know. The LinkedIn is pretend, so go ahead and press",
          press: "Connect & start intros",
        };
      case "general":
        return {
          at: "general",
          text: "Sam’s post is in #general.",
          go: ["Go to #general", () => show("general")],
        };
      case "dm":
        return {
          at: "dm",
          text: "I’m waiting in your DM.",
          go: ["Open Viktor DM", () => show("dm")],
        };
      case "chat":
        return {
          at: "dm",
          text: "This is my own app. It shows who I checked and who I picked. Sending happens back in Slack.",
          go: ["Open Viktor DM", () => show("dm")],
        };
      case "job":
        return {
          at: "dm",
          text: "Everyone I checked for you, including the people I ruled out and why.",
          go: ["Open Viktor DM", () => show("dm")],
        };
      case "settings":
        return {
          at: "dm",
          text: "Disconnect here whenever you like. Anything I haven’t sent yet stays unsent.",
          go: ["Back to Viktor DM", () => show("dm")],
        };
      case "activity":
        return {
          at: "dm",
          text: "Every intro and where it’s got to. Pick one to open its thread.",
          go: ["Open Viktor DM", () => show("dm")],
        };
      case "preview":
        return {
          at: "preview",
          n: 2,
          text: `My pick is ${first}. Here’s why, and what I’d send from your LinkedIn.`,
          go: ["Next", () => (seen = c!._id)],
        };
      case "veto":
        return {
          at: "veto",
          n: 3,
          text: `You’ve got 15 minutes to edit this, skip ${first} or pause me. If you do nothing, it sends.`,
          go: ["Fast-forward", () => run("jump", c)],
        };
      case "paused":
        return {
          at: "veto",
          n: 3,
          text: "Paused. Nothing goes out until you resume, and then you get a fresh 15 minutes.",
          go: ["Resume", () => run("resume")],
        };
      case "wait":
        return {
          at: "thread",
          n: 4,
          text: `It’s out, from your LinkedIn. Now it’s up to ${first}.`,
          go: [
            "Fast-forward",
            () =>
              c!.revision === 1
                ? run("advance", c)
                : hurry
                  ? hurry()
                  : run(
                      "inbound",
                      c,
                      "I’d love to see it. Can we schedule a demo?",
                    ),
          ],
        };
      case "quiet":
        return {
          at: "thread",
          text: `${first} doesn’t write back. Most people don’t. ${other} knows different people.`,
          go: [`Switch to ${other}`, () => switchEmployee(other)],
        };
      case "approve":
        return {
          at: "approve",
          n: 4,
          text: `${first} wrote back, so I drafted a few answers. Nothing goes out until you press`,
          press: "Approve & send",
        };
      case "book":
        return {
          at: "thread",
          n: 5,
          text: `${first} has Sam’s calendar now, so you’re done here.`,
          go: ["Fast-forward", () => run("book", c)],
        };
      case "handoff":
        return {
          at: "sales",
          n: 6,
          text: `${first} booked a call. Sam picks it up from his inbox.`,
          go: ["Open Sales inbox", () => show("sales", c!.profile.id)],
        };
      case "inbox":
        return {
          at: "inbox",
          n: 6,
          text: `Sam gets the call and the whole thread, so ${first} doesn’t have to repeat anything. Threads you mark private never show up here.`,
          go: ["Done", () => (ended = true)],
        };
      case "early":
        return {
          at: "dm",
          text: "Sam sees a thread here once the intro is out. He takes over when there’s a call booked.",
          go: ["Back to Viktor DM", () => show("dm")],
        };
      case "over":
        return {
          at: "who",
          text: `${first ? `I’ll leave ${first} alone from now on.` : "That’s everyone."} ${other} knows different people.`,
          go: [`Switch to ${other}`, () => switchEmployee(other)],
        };
      case "end":
        return {
          at: "who",
          text: "That’s it. Switch teammate or start again from up here.",
          go: ["Close", () => set(false)],
        };
    }
  });
  const at = $derived(card?.at);
  // Point at the way back without dimming the page someone chose to open.
  const away = $derived(at === "dm" || at === "general");
  // Below, then beside, so the message being discussed stays readable.
  const spot = $derived.by(() => {
    if (!box) return { x: 0, y: 0 };
    // Viktor's own pages have room under the sidebar, clear of their tabs.
    if (stop === page && vw >= 1280) return { x: 86, y: vh - h - 16 };
    // Phones only have room at the bottom, clear of the tabs there and up top.
    if (away && vw <= 700) return { x: (vw - w) / 2, y: vh - h - 76 };
    const gap = 12,
      edge = 10;
    const x = Math.max(edge, Math.min(box.x, vw - w - edge)),
      y = Math.max(edge, Math.min(box.y, vh - h - edge));
    if (box.y + box.h + gap + h + edge <= vh)
      return { x, y: box.y + box.h + gap };
    if (box.x + box.w + gap + w + edge <= vw)
      return { x: box.x + box.w + gap, y };
    if (box.x - gap - w >= edge) return { x: box.x - gap - w, y };
    if (box.h < 160 && box.y - gap - h >= edge)
      return { x, y: box.y - gap - h };
    return { x: vw - w - edge, y: vh - h - edge };
  });
  // Phones hide the panes that don't fit. When several show, the main one has the stop.
  function anchors(name?: string) {
    const shown = [
      ...document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`),
    ].filter((el) => el.getClientRects().length);
    const main = shown.filter((el) => el.closest("main")),
      found = main.length ? main : shown;
    // Each step of a thread is its own message, so mark all of it with the time it came.
    return name === "thread"
      ? found.map((el) => el.closest<HTMLElement>(".post") ?? el)
      : found;
  }
  // A stop can change on its own, with a gap while someone types. If focus was on the
  // card, take it along.
  $effect.pre(() => {
    void stop;
    if (document.activeElement?.closest(".card")) moved = true;
  });
  $effect(() => {
    if (!stop) {
      box = undefined;
      return;
    }
    const name = at;
    // Glide between stops, but stay glued to the target while it scrolls.
    gliding = true;
    const settled = setTimeout(() => (gliding = false), 240);
    let frame = 0,
      found = false,
      last = "";
    const track = () => {
      const all = anchors(name);
      if (all.length && !found) {
        found = true;
        for (const el of [all.at(-1)!, all[0]])
          el.scrollIntoView({ block: "nearest" });
      }
      const rects = all.map((el) => el.getBoundingClientRect());
      const clip = all[0]
        ?.closest(".log, main, aside")
        ?.getBoundingClientRect();
      const left = Math.max(
          Math.min(...rects.map((r) => r.left)) - 6,
          (clip?.left ?? 0) + 2,
        ),
        right = Math.min(
          Math.max(...rects.map((r) => r.right)) + 6,
          (clip?.right ?? innerWidth) - 2,
        ),
        top = Math.max(
          Math.min(...rects.map((r) => r.top)) - 6,
          clip?.top ?? 2,
        ),
        bottom = Math.min(
          Math.max(...rects.map((r) => r.bottom)) + 6,
          clip?.bottom ?? innerHeight,
        );
      const next = [left, top, right - left, bottom - top].map(Math.round);
      if (next.join() !== last) {
        last = next.join();
        const [x, y, w, h] = next;
        box = rects.length && h > 16 ? { x, y, w, h } : undefined;
      }
      frame = requestAnimationFrame(track);
    };
    track();
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settled);
    };
  });
  onMount(() => {
    const saved = sessionStorage.getItem("tour");
    if (saved) on = saved === "on";
    else welcome.showModal();
  });
  function set(value: boolean) {
    if (!value && document.activeElement?.closest(".card")) pill.focus();
    on = value;
    ended = false;
    sessionStorage.setItem("tour", value ? "on" : "off");
  }
  async function toggle() {
    if (on && (box || hold)) return set(false);
    set(true);
    if (hold) return;
    moved = true;
    // Reopen the DM, or bring the stop back if a panel or scrolling hid it.
    if (page !== "sales" && !anchors(at).length)
      await show(connected ? "dm" : "general");
    anchors(at)[0]?.scrollIntoView({ block: "nearest" });
  }
  function act() {
    moved = true;
    card?.go?.[1]();
  }
  // Focus follows the tour only when the tour was used to get here: to the
  // card's button, or to the real control when that's what to press.
  function arrive(node: HTMLElement) {
    if (!moved) return;
    moved = false;
    if (document.activeElement?.matches("textarea, input")) return;
    const target = node.querySelector<HTMLElement>(".go") ?? anchors(at)[0];
    if (target.tabIndex < 0) {
      target.tabIndex = -1;
      // The tour's ring already marks it.
      target.style.outline = "none";
    }
    target.focus({ preventScroll: true });
  }
</script>

<svelte:window
  bind:innerWidth={vw}
  bind:innerHeight={vh}
  onclickcapture={(e) => {
    const button = (e.target as Element).closest("button");
    if (card?.press && button?.textContent?.trim() === card.press) moved = true;
  }}
  onkeydown={(e) => {
    if (e.key === "Escape" && box && !document.querySelector("dialog[open]"))
      set(false);
  }}
/>
<div class="r bar">
  <button
    bind:this={pill}
    class={{ on }}
    aria-label={on
      ? box || hold
        ? "Hide tour"
        : "Show tour"
      : connected
        ? "Resume tour"
        : undefined}
    onclick={toggle}
  >
    {on || (connected && vw <= 700)
      ? "Tour"
      : connected
        ? "Resume tour"
        : "Take the tour"}
  </button>
  <label class="r" data-tour="who">
    <span class="wide">You’re</span>
    <select
      aria-label="You’re (switch employee)"
      disabled={busy}
      value={employee}
      onchange={(e) => {
        ended = false;
        switchEmployee(e.currentTarget.value as Employee);
      }}
    >
      {#each employees as e}<option value={e}>{team[e]}</option>{/each}
    </select>
  </label>
  <button
    data-tour="who"
    aria-label="Reset demo"
    disabled={busy}
    onclick={() => {
      ended = false;
      run("reset");
    }}
  >
    <RotateCcw />{vw > 700 ? "Reset demo" : "Reset"}
  </button>
  <a href={video} target="_blank" rel="noreferrer">AI walkthrough ↗</a>
</div>

<dialog
  bind:this={welcome}
  class="sheet"
  aria-labelledby="hello"
  onclose={() => {
    set(on);
    if (!on) pill.focus();
  }}
>
  <img src="/bot.webp" alt="" />
  <div>
    <strong id="hello">Viktor</strong> <span class="tag">APP</span>
    <p>
      Hey, I’m Viktor. In this demo you’re <b>Nina</b>. Maya used to sit next to
      you and runs an agency now, so I’d like to write to her from your
      LinkedIn. You’ll see the note first, and you can stop it.
    </p>
    <p>Everyone here is made up and nothing really gets sent.</p>
    <div class="r">
      <button
        class="go"
        onclick={() => {
          on = moved = true;
          welcome.close();
        }}
      >
        Take the 1-minute tour
      </button>
      <button onclick={() => welcome.close()}>I’ll look around</button>
    </div>
  </div>
</dialog>

{#if stop && box}
  <div
    class={["ring", { away, gliding }]}
    style:left="{box.x}px"
    style:top="{box.y}px"
    style:width="{box.w}px"
    style:height="{box.h}px"
    transition:fade={{ duration: 200 }}
  ></div>
{/if}
<div aria-live="polite">
  {#if stop && card && box}
    {#key stop}
      <div
        class="card"
        role="group"
        aria-label="Tour"
        style:left="{spot.x}px"
        style:top="{spot.y}px"
        style:opacity={h ? undefined : 0}
        bind:offsetWidth={w}
        bind:offsetHeight={h}
        {@attach arrive}
      >
        <img src="/bot.webp" alt="Viktor" />
        <div>
          {card.text}{#if card.press}{" "}<b>{card.press}</b>.{/if}
          {#if stop === "end"}<a href={video} target="_blank" rel="noreferrer">
              Watch it with AI drafts ↗
            </a>{/if}
        </div>
        <div class="r steer">
          {#if card.n}<small>{card.n} of 6</small>{/if}
          {#if stop !== "end"}<button onclick={() => set(false)}>
              Skip tour
            </button>{/if}
          {#if card.go}<button class="go" disabled={busy} onclick={act}>
              {card.go[0]}
            </button>{/if}
        </div>
      </div>
    {/key}
  {/if}
</div>

<style>
  .bar {
    margin-left: auto;
    gap: 4px;
    flex-wrap: wrap;
  }
  .bar a {
    color: var(--lilac);
    white-space: nowrap;
    padding: 0 8px;
  }
  label {
    gap: 6px;
    padding: 0 6px;
  }
  select {
    font: inherit;
    color: white;
    color-scheme: dark;
    background: #29292e;
    border: 1px solid #44444a;
    border-radius: 6px;
    padding: 5px 6px;
    cursor: pointer;
    /* As wide as the name it shows, not the longest one it offers. */
    field-sizing: content;
  }
  /* Leaves room for the demo clock. The last card links the video too. */
  @media (max-width: 1500px) {
    .bar a {
      display: none;
    }
  }
  @media (max-width: 900px) {
    :global(#v) .bar {
      display: contents;
    }
  }
  @media (max-width: 700px) {
    label {
      padding: 0;
    }
    /* A full-size target around the same small pill the buttons show. */
    select {
      border: solid transparent;
      border-width: 6px 0;
      border-radius: 14px;
      background-clip: padding-box;
      padding: 0 2px 0 8px;
      max-width: 118px;
      text-overflow: ellipsis;
    }
  }
  .ring {
    position: fixed;
    z-index: 5;
    pointer-events: none;
    border-radius: 9px;
    box-shadow:
      0 0 0 2px #a78bfa,
      0 0 0 200vmax rgb(26 6 28 / 0.42);
  }
  .ring.gliding {
    transition: 0.22s ease-out;
    transition-property: left, top, width, height;
  }
  .ring.away {
    box-shadow: 0 0 0 2px #a78bfa;
  }
  :global(#v) .card {
    position: fixed;
    z-index: 6;
    box-sizing: border-box;
    width: min(320px, calc(100vw - 20px));
    display: grid;
    grid-template-columns: 24px 1fr;
    gap: 10px;
    padding: 14px;
    border-radius: 10px;
    box-shadow: 0 8px 30px #0005;
    animation: sheet 0.2s ease-out;
    text-wrap: pretty;
  }
  :global(#v) .card .steer {
    grid-column: 1 / -1;
    margin: 2px 0 0;
    gap: 2px;
    justify-content: flex-end;
  }
  :global(#v) .card small {
    color: #616061;
    margin: 0 auto 0 0;
  }
  :global(#v) .card a {
    display: block;
    color: #1264a3;
  }
  @media (prefers-reduced-motion: reduce) {
    .ring.gliding {
      transition: none;
    }
  }
</style>
