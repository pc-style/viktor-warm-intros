<script lang="ts">
  import { onMount } from "svelte";
  import {
    ArrowLeft,
    BriefcaseBusiness,
    CircleUserRound,
    GraduationCap,
    Globe2,
    Newspaper,
    Users,
    Building2,
    ArrowRight,
  } from "@lucide/svelte";
  import type { Connection } from "../../convex/provider";
  import { team, type Employee } from "../../convex/team";
  import { page as pageOf } from "../../convex/world/pages";
  let { profile, close }: { profile: Connection; close: () => void } = $props();
  let dialog: HTMLDialogElement;
  onMount(() => {
    dialog.showModal();
    return () => dialog.close();
  });
  const info = $derived(profile.details);
  // People from convex/world. Maya, Jo, Rosa and Ben are written by hand.
  const page = $derived(profile.met ? pageOf(profile) : undefined);
  const mutual = $derived(
    page?.mutual.filter((name) => name !== team[profile.employee as Employee]),
  );
  // The files in static/. Everyone else gets initials and their company's color.
  const portraits = ["ben", "jo", "maya", "rosa"];
  const initials = $derived(
    profile.name
      .split(" ")
      .map((part) => part[0])
      .join("")
      .slice(0, 2),
  );
  const sections = [
    ["About", CircleUserRound],
    ["Activity", Newspaper],
    ["Experience", BriefcaseBusiness],
    ["Education", GraduationCap],
  ] as const;
  function jump(id: string) {
    dialog.querySelector("#" + id)?.scrollIntoView({ block: "start" });
  }
</script>

<dialog bind:this={dialog} aria-label="LinkedIn profile" onclose={close}>
  <header>
    <nav>
      <button
        class="logo"
        aria-label="Profile top"
        onclick={() => (dialog.scrollTop = 0)}
      >
        in
      </button>
      <span>Demo profile</span>
      {#if info}{#each sections.filter(([title]) => title !== "About" || profile.about) as [title, Icon]}<button
            class="section"
            onclick={() => jump(title)}
          >
            <Icon size={21} />{title}
          </button>{/each}{/if}
      <button class="back" onclick={() => dialog.close()}>
        <ArrowLeft size={17} /> Back to Viktor
      </button>
    </nav>
  </header>
  <div class="layout" style:--brand={info?.color ?? "#345"}>
    <div>
      <article class="intro">
        <div class="cover">
          {#if info?.city}<img src="/{info.city}.webp" alt="" />{/if}
        </div>
        <div class="bio">
          {#if portraits.includes(profile.id)}<img
              class="portrait"
              src="/{profile.id}.webp"
              alt=""
            />{:else}<span class="portrait initials" aria-hidden="true">
              {initials}
            </span>{/if}
          <div class="identity">
            <div>
              <h1>{profile.name} <small>· 1st</small></h1>
              <div class="headline">
                {profile.role} at {profile.company}{info
                  ? ` | ${info.headline}`
                  : ""}
              </div>
              <div class="location">{profile.location}</div>
              {#if info}<b class="counts">
                  {info.followers} followers · 500+ connections
                </b>{/if}
              {#if mutual?.length}<div class="muted">
                  {mutual[0]}{mutual.length > 2
                    ? ` and ${mutual.length - 1} other mutual connections`
                    : mutual.length > 1
                      ? ` and ${mutual[1]} are mutual connections`
                      : " is a mutual connection"}
                </div>{/if}
            </div>
            {#if info}<div class="affiliation">
                <button onclick={() => jump("Experience")}>
                  <span class="mark">
                    {profile.company[0]}
                  </span>{profile.company}
                </button>
                <button onclick={() => jump("Education")}>
                  <GraduationCap color="#315f8b" size={31} />{info.school}
                </button>
              </div>{/if}
          </div>
          {#if info}<div class="actions">
              <button class="primary" onclick={() => jump("Activity")}>
                <Newspaper size={17} />View activity
              </button><button onclick={() => jump("Experience")}>
                Experience
              </button>
            </div>{/if}
        </div>
      </article>
      {#if profile.about}<article id="About">
          <h2>About</h2>
          {profile.about}
        </article>{/if}
      {#if info}
        <article id="Activity">
          <h2>Activity</h2>
          <div class="row">
            {#if portraits.includes(profile.id)}<img
                class="mini"
                src="/{profile.id}.webp"
                alt=""
              />{:else}<span class="mini initials" aria-hidden="true">
                {initials}
              </span>{/if}
            <div>
              <strong>{profile.name}</strong>
              <div class="muted">
                {profile.role} at {profile.company} · {page?.latest.age ?? "2d"} ·
                <Globe2 size={13} />
              </div>
            </div>
          </div>
          <p>{info.post}</p>
        </article>
        <article id="Experience">
          <h2>Experience</h2>
          <div class="row">
            <span class="mark">{profile.company[0]}</span>
            <div>
              <strong>{profile.role}</strong>
              <div>{profile.company} · Full-time</div>
              <div class="muted">
                {info.year} – Present · {profile.location}
              </div>
            </div>
          </div>
          <div class="row">
            <Building2 size={38} color="#60768a" />
            <div>
              <strong>{info.title}</strong>
              <div>{info.previous} · Full-time</div>
              <div class="muted">
                {page?.before.from.slice(0, 4) ?? info.year - 4} – {info.year}
              </div>
            </div>
          </div>
        </article>
        <article id="Education">
          <h2>Education</h2>
          <div class="row">
            <GraduationCap size={40} color="#315f8b" />
            <div>
              <strong>{info.school}</strong>
              <div>{info.degree}</div>
              {#if page}<div class="muted">{page.studied.join(" – ")}</div>{/if}
            </div>
          </div>
        </article>
      {/if}
    </div>
    <aside>
      {#if info}<article>
          <h2>Highlights</h2>
          <div class="row">
            <Users size={30} />
            <div>
              <strong>
                {profile.employee} and {profile.name.split(" ")[0]}
                {profile.workedTogether ? "worked together" : "are connected"}
              </strong>
              {#if profile.met}<p>{profile.met}</p>
              {:else if profile.workedTogether}<p>
                  They were teammates at {info.previous}.
                </p>{/if}
            </div>
          </div>
        </article>{/if}
      <article>
        <h2>Company</h2>
        <div class="row">
          <span class="mark">{profile.company[0]}</span>
          <div>
            <strong>{profile.company}</strong>
            <div class="muted">
              {profile.facts?.overview ?? profile.location}
            </div>
          </div>
        </div>
        {#if info}<button class="more" onclick={() => jump("Experience")}>
            View experience <ArrowRight size={18} />
          </button>{/if}
      </article>
    </aside>
  </div>
</dialog>

<style>
  dialog,
  dialog * {
    box-sizing: border-box;
  }
  dialog {
    width: 100%;
    height: 100%;
    max-width: none;
    max-height: none;
    margin: 0;
    border: 0;
    padding: 0;
    background: #f4f2ee;
    color: #191919;
    font:
      14px/1.45 -apple-system,
      BlinkMacSystemFont,
      Arial,
      sans-serif;
    overscroll-behavior: contain;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 1;
    background: white;
    border-bottom: 1px solid #ddd;
  }
  nav,
  .layout {
    max-width: 1128px;
    width: 94%;
    margin: auto;
  }
  nav,
  button,
  .row,
  .actions {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  nav {
    height: 54px;
    color: #555;
  }
  nav span {
    margin-right: auto;
  }
  button {
    background: none;
    font: inherit;
    font-weight: 600;
    color: inherit;
    cursor: pointer;
    border: none;
    padding: 0;
    text-align: left;
  }
  button:hover {
    color: #0a66c2;
    text-decoration: underline;
  }
  .logo {
    background: #0a66c2;
    color: white;
    border-radius: 3px;
    font: bold 31px/34px Arial;
    letter-spacing: -2px;
    width: 34px;
    justify-content: center;
    padding-right: 2px;
  }
  .section {
    font-size: 12px;
    font-weight: 400;
    flex-direction: column;
    gap: 0;
    width: 78px;
  }
  .back {
    border-left: 1px solid #ddd;
    padding-left: 20px;
    margin-left: 12px;
    height: 100%;
    color: #0a66c2;
  }
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 316px;
    gap: 22px;
    padding: 22px 0 48px;
  }
  article {
    background: #fff;
    border: 1px solid #deddd9;
    border-radius: 9px;
    margin-bottom: 10px;
    padding: 22px 24px;
    overflow: hidden;
    scroll-margin-top: 66px;
  }
  .intro {
    padding: 0;
  }
  .cover {
    aspect-ratio: 4;
    background: var(--brand);
  }
  .cover img {
    width: 100%;
    height: 100%;
    display: block;
    object-fit: cover;
  }
  .bio {
    padding: 0 24px 24px;
    display: flow-root;
  }
  .portrait {
    width: 160px;
    height: 160px;
    display: block;
    border: 4px solid #fff;
    border-radius: 50%;
    margin: -98px 0 26px;
    position: relative;
  }
  .identity {
    display: grid;
    grid-template-columns: 1fr 245px;
    gap: 18px;
    margin-top: 16px;
  }
  h1,
  h2,
  p {
    margin: 0;
  }
  h1 {
    font-size: 24px;
    line-height: 1.25;
  }
  h2 {
    font-size: 20px;
    margin-bottom: 12px;
  }
  small,
  .location,
  .muted,
  .counts {
    color: #626262;
  }
  small {
    font-weight: 400;
    font-size: 14px;
  }
  .headline,
  strong {
    font-size: 16px;
  }
  .headline {
    margin-top: 4px;
  }
  .location,
  p {
    margin-top: 10px;
  }
  .counts {
    display: block;
    margin-top: 5px;
  }
  .affiliation button + button {
    margin-top: 10px;
  }
  .mark {
    display: grid;
    place-items: center;
    color: white;
    background: var(--brand);
    font: bold 24px Georgia;
    border-radius: 3px;
    width: 42px;
    height: 42px;
    flex: none;
  }
  .affiliation .mark {
    width: 31px;
    height: 31px;
    font-size: 19px;
  }
  .actions {
    margin-top: 16px;
  }
  .actions button {
    border: 1px solid #0a66c2;
    border-radius: 22px;
    padding: 4px 16px;
    color: #0a66c2;
    font-size: 16px;
    gap: 6px;
  }
  .actions button:hover {
    background: #e7f3ff;
    text-decoration: none;
  }
  .actions .primary {
    background: #0a66c2;
    color: white;
  }
  .actions .primary:hover,
  .logo:hover {
    background: #004182;
    color: white;
    text-decoration: none;
  }
  .row {
    align-items: flex-start;
    gap: 13px;
  }
  .row :global(svg),
  .affiliation :global(svg) {
    flex: none;
  }
  .row + .row {
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid #ddd;
  }
  .mini {
    width: 44px;
    border-radius: 50%;
  }
  .initials {
    display: grid;
    place-items: center;
    background: var(--brand);
    color: white;
    font-size: 56px;
    font-weight: 600;
  }
  .mini.initials {
    flex: none;
    height: 44px;
    font-size: 16px;
  }
  .muted :global(svg) {
    vertical-align: middle;
  }
  aside article {
    padding: 20px;
  }
  .more {
    border-top: 1px solid #ddd;
    margin: 18px -20px -20px;
    justify-content: center;
    width: calc(100% + 40px);
    padding: 10px;
    color: #555;
  }
  @media (max-width: 960px) {
    .layout {
      grid-template-columns: 1fr 270px;
      gap: 10px;
    }
    .identity {
      display: block;
    }
    .affiliation {
      display: none;
    }
    .portrait {
      width: 120px;
      height: 120px;
      margin: -70px 0 14px;
    }
  }
  @media (max-width: 760px) {
    .layout {
      display: block;
      width: 100%;
      padding-top: 0;
    }
    .section {
      display: none;
    }
    article {
      border-radius: 0;
      padding: 16px;
      border-inline: 0;
    }
    .bio {
      padding: 0 16px 18px;
    }
    .portrait {
      width: 106px;
      height: 106px;
      margin-top: -58px;
    }
    .back {
      padding-left: 10px;
      margin: 0;
    }
    .actions button {
      font-size: 14px;
      padding: 6px 12px;
    }
    nav {
      gap: 6px;
    }
    .logo {
      transform: scale(0.9);
    }
  }
</style>
