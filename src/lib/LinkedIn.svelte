<script lang="ts">
  import { onMount, tick } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import {
    ArrowLeft,
    ArrowRight,
    Bell,
    BriefcaseBusiness,
    ChevronDown,
    ChevronUp,
    Clock,
    Earth,
    Gem,
    Grip,
    Heart,
    House,
    Menu,
    MessageCircleMore,
    MessageSquareText,
    Repeat2,
    Search,
    Send,
    ShieldCheck,
    ThumbsUp,
    UserPlus,
    Users,
    X,
  } from "@lucide/svelte";
  import type { FunctionReturnType } from "convex/server";
  import type { api } from "../../convex/_generated/api";
  import type { Connection } from "../../convex/provider";
  import { logos, pages } from "../../convex/demoProfiles";
  import { team, type Employee } from "../../convex/team";
  import { page as derive } from "../../convex/world/pages";
  type Contact = NonNullable<
    FunctionReturnType<typeof api.intros.view>
  >["contacts"][number];
  let {
    contact,
    contacts,
    viewer,
    open,
    discuss,
    close,
  }: {
    contact: Contact;
    contacts: Contact[];
    viewer: string;
    open: (id: Contact["_id"]) => void;
    /** Takes the reader to this person's thread with Viktor. */
    discuss: () => void;
    close: () => void;
  } = $props();
  let dialog: HTMLDialogElement,
    more = $state<HTMLElement>(),
    info = $state<HTMLElement>();
  let messaging = $state(false),
    allPosts = $state(false),
    allSkills = $state(false);
  const toggled = new SvelteSet<string>();
  onMount(() => {
    dialog.showModal();
    return () => dialog.close();
  });

  // Gateway profiles have no details, so a real person can never match a demo page.
  const pageOf = (p: Connection): (typeof pages)[string] =>
    p.details ? (pages[p.id] ?? derive(p)) : undefined;
  const nameOf = (employee: string) => team[employee as Employee] ?? employee;
  const profile = $derived(contact.profile),
    details = $derived(profile.details),
    page = $derived(pageOf(profile)),
    first = $derived(profile.name.split(" ")[0]),
    owner = $derived(nameOf(profile.employee)),
    degree = $derived(owner === viewer ? "1st" : "2nd"),
    ruledOut = $derived(contact.reason === contact.blocked),
    quote = $derived(profile.signal && page?.quote),
    mutual = $derived(page?.mutual.filter((name) => name !== viewer) ?? []);
  const posts = $derived(
    details
      ? [{ text: details.post, ...page?.latest }, ...(page?.older ?? [])]
      : [],
  );
  const started = $derived(`${details?.year}-${page?.month ?? "01"}`);
  const jobs = $derived(
    details
      ? [
          {
            title: profile.role,
            company: profile.company,
            from: started,
            to: "",
            text: page?.now,
          },
          {
            title: details.title,
            company: details.previous,
            from: page?.before.from ?? `${details.year - 4}-01`,
            to: started,
            text: page?.before.text,
          },
          ...(page?.earlier ?? []).map((job) => ({ ...job, text: undefined })),
        ]
      : [],
  );
  const others = $derived(
    contacts.filter((c) => c._id !== contact._id).slice(0, 4),
  );
  const strangers = $derived(page?.viewed.slice(0, 5 - others.length) ?? []);

  const month = (date: string) =>
    new Date(date + "-01T00:00").toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });
  function dates(from: string, to: string) {
    const count = (date: string) => {
      const [year, month] = date.split("-").map(Number);
      return year * 12 + month;
    };
    const now = new Date(),
      end = to ? count(to) : now.getFullYear() * 12 + now.getMonth() + 1,
      total = end - count(from) + 1,
      years = Math.floor(total / 12),
      months = total % 12;
    const length = [
      years && `${years} yr${years > 1 ? "s" : ""}`,
      months && `${months} mo${months > 1 ? "s" : ""}`,
    ];
    return `${month(from)} - ${to ? month(to) : "Present"} · ${length.filter(Boolean).join(" ")}`;
  }
  const tints = [
    "#44712e",
    "#915907",
    "#0a66c2",
    "#8344cc",
    "#b24020",
    "#01754f",
    "#56687a",
  ];
  const tint = (name: string) =>
    tints[
      [...name].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 997, 0) %
        tints.length
    ];
  const photoOf = (p: Connection) => (pageOf(p)?.photo ? `/${p.id}.webp` : "");

  function toggle(key: string) {
    if (!toggled.delete(key)) toggled.add(key);
  }
  function jump(id: string) {
    const target = dialog.querySelector<HTMLElement>("#" + id);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "start" });
  }
  async function visit(c: Contact, message = false) {
    open(c._id);
    messaging = message;
    allPosts = allSkills = false;
    await tick();
    dialog.scrollTo({ top: 0, behavior: "instant" });
    dialog.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }
</script>

{#snippet avatar(
  name: string,
  size: number,
  photo = name === team.Nina ? "/nina.webp" : "",
)}
  {#if photo}<img
      class="avatar"
      src={photo}
      alt=""
      width={size}
      height={size}
    />{:else}<span
      class="avatar"
      aria-hidden="true"
      style:width="{size}px"
      style:height="{size}px"
      style:font-size="{size * 0.44}px"
      style:background={tint(name)}
    >
      {name[0]}
    </span>{/if}
{/snippet}
{#snippet logo(name: string, size: number, color = "")}
  {const mark = $derived(logos[name] ?? (color ? undefined : logos.Unknown))}
  {#if mark}<svg
      class="logo"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      style:background={mark[0]}
      aria-hidden="true"
    >
      <path d={mark[2]} fill={mark[1]} fill-rule="evenodd" />
    </svg>{:else}<span
      class="logo"
      aria-hidden="true"
      style:width="{size}px"
      style:height="{size}px"
      style:font-size="{size * 0.5}px"
      style:background={color}
    >
      {name[0]}
    </span>{/if}
{/snippet}
{#snippet badge(p: Connection)}{#if pageOf(p)?.verified}<ShieldCheck
      class="verified"
      size={16}
      role="img"
      aria-label="Verified"
    />{/if}{/snippet}

<dialog
  bind:this={dialog}
  aria-label="{profile.name} on LinkedIn"
  onclose={close}
>
  <header>
    <button
      class="in"
      aria-label="Top of profile in LinkedIn"
      onclick={() => dialog.scrollTo({ top: 0 })}
    >
      in
    </button>
    <div class="search" aria-hidden="true"><Search size={16} />Search</div>
    <nav aria-label="LinkedIn">
      <span aria-hidden="true"><House />Home</span>
      <span aria-hidden="true"><Users />My Network</span>
      <span aria-hidden="true"><BriefcaseBusiness />Jobs</span>
      <button onclick={() => (messaging = true)}>
        <MessageCircleMore />Messaging
      </button>
      <span aria-hidden="true"><Bell />Notifications</span>
      <span class="wide" aria-hidden="true"><Menu />More</span>
    </nav>
    <span class="me" aria-hidden="true">
      {@render avatar(viewer, 24)}
      <span>Me <ChevronDown size={12} /></span>
    </span>
    <span class="wide business" aria-hidden="true">
      <Grip /><span>For Business <ChevronDown size={12} /></span>
    </span>
    <div class="exit">
      <button onclick={() => dialog.close()}>
        <ArrowLeft size={16} />Back to Viktor
      </button>
      <small>Demo profile</small>
    </div>
  </header>
  <div class="layout">
    <div>
      <article class="intro">
        <div class="cover">
          {#if details?.city}<picture>
              <source
                type="image/avif"
                srcset="/{details.city}-1200.avif 1200w, /{details.city}.avif 1600w"
                sizes="(max-width: 760px) 100vw, 790px"
              />
              <img
                src="/{details.city}.webp"
                width="1600"
                height="400"
                alt=""
              />
            </picture>{/if}
        </div>
        <div class="bio">
          <div class="portrait">
            {@render avatar(profile.name, 152, photoOf(profile))}
          </div>
          <div class="identity">
            <div>
              <h1 tabindex="-1">
                {profile.name}
                {@render badge(profile)}
                <small>
                  {#if page?.pronouns}{page.pronouns}{/if} · {degree}
                </small>
              </h1>
              <div class="headline">
                {profile.role} at {profile.company}{details
                  ? ` | ${details.headline}`
                  : ""}
              </div>
              <div class="location">
                {#if profile.location}{profile.location} ·&nbsp;{/if}<button
                  class="link"
                  onclick={() => info?.showPopover()}
                >
                  Contact info
                </button>
              </div>
              {#if details}<div class="counts">
                  {details.followers}
                  {Number(details.followers.replace(",", "")) < 500
                    ? "connections"
                    : "followers · 500+ connections"}
                </div>{/if}
              {#if mutual.length}<div class="mutual">
                  <span>
                    {#each mutual.slice(0, 2) as name}{@render avatar(
                        name,
                        28,
                      )}{/each}
                  </span>
                  <div>
                    <b>{mutual[0]}</b>
                    {mutual.length > 2
                      ? `and ${mutual.length - 1} other mutual connections`
                      : mutual.length > 1
                        ? `and ${mutual[1]} are mutual connections`
                        : "is a mutual connection"}
                  </div>
                </div>{/if}
            </div>
            {#if details}<div class="affiliation">
                <button onclick={() => jump("Experience")}>
                  {@render logo(profile.company, 32, details.color)}
                  {profile.company}
                </button>
                <button onclick={() => jump("Education")}>
                  {@render logo(details.school, 32)}
                  {details.school}
                </button>
              </div>{/if}
          </div>
          <div class="actions">
            <button class="pill primary" onclick={() => (messaging = true)}>
              <Send size={16} />Message
            </button>
            {#if page?.open}<button class="pill blue" popovertarget="open-to">
                Open to
              </button>
              <div id="open-to" class="menu" popover="auto">
                {#each page.open as item}<div>{item}</div>{/each}
              </div>{/if}
            <button class="pill" popovertarget="more-menu">More</button>
            <div id="more-menu" class="menu" popover="auto" bind:this={more}>
              <button
                onclick={() => {
                  more?.hidePopover();
                  info?.showPopover();
                }}
              >
                <Users size={20} />Contact info
              </button>
              {#if details}<button
                  onclick={() => {
                    more?.hidePopover();
                    jump("Activity");
                  }}
                >
                  <MessageSquareText size={20} />Recent activity
                </button>{/if}
            </div>
          </div>
        </div>
      </article>
      <div class="info" popover="auto" bind:this={info}>
        <button
          class="round"
          aria-label="Close contact info"
          onclick={() => info?.hidePopover()}
        >
          <X />
        </button>
        <h2>{profile.name}</h2>
        <p>
          <b>Works at</b><br />{profile.company}{profile.facts?.overview
            ? ` · ${profile.facts.overview}`
            : ""}
        </p>
        {#if details}<p>
            <b>About this profile</b><br />{first}, {profile.company} and every number
            here are made up for the Viktor demo.
          </p>{/if}
      </div>

      <section class="viktor" aria-label="Viktor’s reason">
        <h2>
          <img src="/bot.webp" alt="" />Why Viktor {ruledOut
            ? "skipped"
            : "picked"}
          {first}
        </h2>
        {#if ruledOut}<p>{contact.blocked}</p>
        {:else}
          {#if profile.signal}<p>
              {profile.signal}
              {#if quote}<button class="link" onclick={() => jump("reason")}>
                  See the post
                </button>{/if}
            </p>{:else}<p>{contact.reason}</p>{/if}
          <div class="facts">
            <div>
              {@render avatar(owner, 32)}
              <div>
                <b>
                  {owner === viewer
                    ? "You"
                    : `${owner.split(" ")[0]} and ${first}`}
                  {!profile.workedTogether
                    ? owner === viewer
                      ? `and ${first} are connected`
                      : "are connected"
                    : details && !profile.met
                      ? `both worked at ${details.previous}`
                      : "worked together"}
                </b>
                {#if profile.met}<small>{profile.met}</small>{/if}
                {#if profile.lastContactDays != null}<small>
                    Last in touch {profile.lastContactDays} days ago
                  </small>{/if}
              </div>
            </div>
            {#if profile.facts?.task && profile.facts.overview}<div>
                {@render logo(profile.company, 32, details?.color ?? "#56687a")}
                <div>
                  <b>{profile.company} writes {profile.facts.task}</b>
                  <small>{profile.facts.overview}</small>
                </div>
              </div>{/if}
          </div>
        {/if}
      </section>

      {#if profile.about}<article id="About" tabindex="-1">
          <h2>About</h2>
          <p>{profile.about}</p>
        </article>{/if}
      {#if details}
        <article id="Activity" tabindex="-1">
          <h2>Activity</h2>
          <div class="dim">{details.followers} followers</div>
          <div class={["posts", { one: posts.length === 1 }]}>
            {#each posts.slice(0, allPosts ? undefined : 2) as post, i}
              {const at = $derived(quote ? post.text.indexOf(quote) : -1)}
              {const liked = $derived(toggled.has(profile.id + i))}
              <div
                class={["post", { why: at >= 0 }]}
                id={at >= 0 ? "reason" : undefined}
                tabindex="-1"
              >
                {#if at >= 0}<div class="tag">
                    <img src="/bot.webp" alt="" />Why Viktor picked {first}
                  </div>{/if}
                <div class="author">
                  {@render avatar(profile.name, 48, photoOf(profile))}
                  <div>
                    <b>{profile.name}</b>
                    {@render badge(profile)}
                    <span class="dim">· {degree}</span>
                    <small>{profile.role} at {profile.company}</small>
                    <small>
                      {#if post.age}{post.age} ·&nbsp;{/if}<Earth size={13} />
                    </small>
                  </div>
                </div>
                <p>
                  {#if quote && at >= 0}{post.text.slice(0, at)}<mark>
                      {quote}
                    </mark>{post.text.slice(
                      at + quote.length,
                    )}{:else}{post.text}{/if}
                </p>
                <div class="counters">
                  <button
                    class={{ liked }}
                    aria-pressed={liked}
                    aria-label="Like, {(post.likes ?? 0) + Number(liked)}"
                    onclick={() => toggle(profile.id + i)}
                  >
                    <ThumbsUp
                      size={18}
                      fill={liked ? "currentColor" : "none"}
                    />{(post.likes ?? 0) + Number(liked)}
                  </button>
                  <span>
                    <MessageSquareText
                      size={18}
                      role="img"
                      aria-label="Comments"
                    />{post.comments ?? 0}
                  </span>
                  <span>
                    <Repeat2
                      size={18}
                      role="img"
                      aria-label="Reposts"
                    />{post.reposts ?? 0}
                  </span>
                  <span class="reactions" aria-hidden="true">
                    <i><ThumbsUp size={10} fill="currentColor" /></i>
                    {#if (post.likes ?? 0) > 50}<i class="love">
                        <Heart size={10} fill="currentColor" />
                      </i>{/if}
                  </span>
                </div>
              </div>
            {/each}
          </div>
          {#if posts.length > 2}<button
              class="all"
              onclick={() => (allPosts = !allPosts)}
            >
              {#if allPosts}Show less{:else}Show all posts <ArrowRight
                  size={16}
                />{/if}
            </button>{/if}
        </article>
        <article id="Experience" tabindex="-1">
          <h2>Experience</h2>
          {#each jobs as job, i}<div class="row">
              {@render logo(job.company, 48, i ? "" : details.color)}
              <div>
                <b>{job.title}</b>
                {#if !job.to}<span class="present">Present</span>{/if}
                <div>{job.company} · Full-time</div>
                <div class="dim">{dates(job.from, job.to)}</div>
                {#if !i}<div class="dim">{profile.location}</div>{/if}
                {#if job.text}<p>{job.text}</p>{/if}
                {#if !i && page && page.skills.length > 2}<p class="gem">
                    <Gem size={16} />{page.skills[0][0]}, {page.skills[1][0]} and
                    +{page.skills.length - 2} skill{page.skills.length > 3
                      ? "s"
                      : ""}
                  </p>{/if}
              </div>
            </div>{/each}
        </article>
        <article id="Education" tabindex="-1">
          <h2>Education</h2>
          <div class="row">
            {@render logo(details.school, 48)}
            <div>
              <b>{details.school}</b>
              <div>{details.degree}</div>
              {#if page}<div class="dim">{page.studied.join(" – ")}</div>{/if}
            </div>
          </div>
        </article>
      {/if}
      {#if page}<article id="Skills" tabindex="-1">
          <h2>Skills ({page.skills.length})</h2>
          {#each page.skills.slice(0, allSkills ? undefined : 2) as [skill, endorsements]}<div
              class="skill"
            >
              <b>{skill}</b>
              <div>
                {@render logo(profile.company, 24, details?.color)}
                {profile.role} at {profile.company}
              </div>
              <div><Users size={22} />{endorsements} endorsements</div>
            </div>{/each}
          {#if page.skills.length > 2}<button
              class="all"
              onclick={() => (allSkills = !allSkills)}
            >
              {#if allSkills}Show less{:else}Show all {page.skills.length} skills
                <ArrowRight size={16} />{/if}
            </button>{/if}
        </article>{/if}
    </div>
    {#if others.length || strangers.length}<aside>
        <article>
          <h2>People also viewed</h2>
          {#each others as c (c._id)}<div class="person">
              {@render avatar(c.profile.name, 48, photoOf(c.profile))}
              <div>
                <button class="name" onclick={() => visit(c)}>
                  {c.profile.name}
                </button>
                {@render badge(c.profile)}
                <span class="dim">
                  · {nameOf(c.profile.employee) === viewer ? "1st" : "2nd"}
                </span>
                <div>
                  {c.profile.role} at {c.profile.company}
                </div>
                <button class="pill" onclick={() => visit(c, true)}>
                  <Send size={16} />Message
                </button>
              </div>
            </div>{/each}
          {#each strangers as [name, headline] (name)}<div class="person">
              {@render avatar(name, 48)}
              <div>
                <b>{name}</b> <span class="dim">· 2nd</span>
                <div>{headline}</div>
                <button
                  class="pill"
                  aria-pressed={toggled.has(name)}
                  onclick={() => toggle(name)}
                >
                  {#if toggled.has(name)}<Clock
                      size={16}
                    />Pending{:else}<UserPlus size={16} />Connect{/if}
                </button>
              </div>
            </div>{/each}
        </article>
      </aside>{/if}
  </div>
  <section class={["dock", { open: messaging }]} aria-label="Messaging">
    <button
      class="bar"
      aria-expanded={messaging}
      onclick={() => (messaging = !messaging)}
    >
      {@render avatar(viewer, 32)}
      Messaging
      {#if messaging}<ChevronDown size={20} />{:else}<ChevronUp
          size={20}
        />{/if}
    </button>
    {#if messaging}
      <div class="with">
        <b>{profile.name}</b>
        <small>{profile.role} at {profile.company}</small>
      </div>
      <div class="thread">
        {#each contact.history as message}<div class="message">
            {#if message.incoming}{@render avatar(
                profile.name,
                32,
                photoOf(profile),
              )}{:else}{@render avatar(owner, 32)}{/if}
            <div>
              <b>{message.incoming ? profile.name : owner}</b>
              <div>{message.body}</div>
            </div>
          </div>{:else}<p class="dim">No messages with {first} yet.</p>{/each}
      </div>
      {#if owner === viewer && !contact.blocked}<div class="reply">
          <button
            class="pill primary"
            onclick={() => {
              discuss();
              dialog.close();
            }}
          >
            Continue in Viktor
          </button>
        </div>{/if}
    {/if}
  </section>
</dialog>

<style>
  dialog,
  dialog * {
    box-sizing: border-box;
  }
  dialog {
    --line: #dfdeda;
    --dim: #666;
    --blue: #0a66c2;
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
      14px/1.5 -apple-system,
      system-ui,
      "Segoe UI",
      Roboto,
      "Helvetica Neue",
      Ubuntu,
      sans-serif;
    -webkit-font-smoothing: antialiased;
    -webkit-text-size-adjust: 100%;
    overscroll-behavior: contain;
  }
  @media (prefers-reduced-motion: no-preference) {
    dialog {
      scroll-behavior: smooth;
    }
  }
  button {
    display: inline-flex;
    align-items: center;
    background: none;
    border: 0;
    padding: 0;
    font: inherit;
    font-weight: 600;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  button:hover {
    color: var(--blue);
  }
  :is(button, [tabindex]):focus-visible {
    outline: 2px solid var(--blue);
    outline-offset: 2px;
  }
  [tabindex="-1"]:focus {
    outline: none;
  }
  h1,
  h2,
  p {
    margin: 0;
  }
  h2 {
    font-size: 20px;
    line-height: 1.25;
    font-weight: 600;
    letter-spacing: -0.01em;
  }
  b {
    font-weight: 600;
  }
  small {
    font-size: 12px;
    color: var(--dim);
  }
  .dim {
    color: var(--dim);
  }
  .link {
    color: var(--blue);
  }
  .link:hover {
    text-decoration: underline;
  }
  .avatar {
    display: inline-grid;
    place-items: center;
    flex: none;
    border-radius: 50%;
    object-fit: cover;
    color: #fff;
    line-height: 1;
  }
  .logo {
    display: grid;
    place-items: center;
    flex: none;
    border-radius: 4px;
    color: #fff;
    font-weight: 600;
    line-height: 1;
  }
  dialog :global(.verified) {
    vertical-align: -2px;
    color: #404040;
  }

  header {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    height: 53px;
    padding: 0 24px;
    background: #fff;
    border-bottom: 1px solid var(--line);
    font-size: 12px;
    line-height: 1.25;
    color: #404040;
  }
  header,
  header :is(span, button) {
    white-space: nowrap;
  }
  .in {
    justify-content: center;
    width: 34px;
    height: 34px;
    padding: 0 2px 1px 0;
    background: var(--blue);
    color: #fff;
    border-radius: 3px;
    font:
      bold 28px/1 Arial,
      sans-serif;
    letter-spacing: -1.5px;
  }
  .in:hover {
    color: #fff;
    background: #004182;
  }
  .search {
    display: flex;
    align-items: center;
    gap: 10px;
    width: min(280px, 20vw);
    height: 32px;
    margin-left: 12px;
    padding: 0 16px;
    border: 1px solid #8c8c8c;
    border-radius: 16px;
    font-size: 14px;
    color: var(--dim);
  }
  nav {
    display: flex;
    justify-content: center;
    flex: 1;
  }
  nav > *,
  .me,
  .business {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-width: 80px;
    font-weight: 400;
  }
  .me span,
  .business span {
    display: flex;
    align-items: center;
    gap: 2px;
  }
  header .avatar {
    display: grid;
  }
  .business {
    border-left: 1px solid var(--line);
    height: 100%;
    justify-content: center;
    padding-left: 12px;
  }
  .exit {
    margin-left: 20px;
    text-align: center;
  }
  .exit button {
    gap: 4px;
    font-size: 14px;
    color: var(--blue);
  }
  .exit button:hover {
    text-decoration: underline;
  }
  .exit small {
    display: block;
    font-size: 11px;
  }

  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 312px;
    align-items: start;
    gap: 24px;
    width: min(1128px, 100% - 48px);
    margin: auto;
    padding: 24px 0 72px;
  }
  article,
  .viktor {
    margin-bottom: 8px;
    padding: 24px;
    background: #fff;
    border: 1px solid var(--line);
    border-radius: 8px;
    overflow: hidden;
    scroll-margin-top: 65px;
  }

  .intro {
    padding: 0;
  }
  .cover {
    aspect-ratio: 4;
    background: linear-gradient(
      105deg,
      #a0b4b7 55%,
      #b4c5c7 55% 78%,
      #cdd8d8 78%
    );
  }
  .cover img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .bio {
    padding: 0 24px 24px;
  }
  .portrait {
    position: relative;
    width: 160px;
    height: 160px;
    margin-top: -98px;
    padding: 4px;
    border-radius: 50%;
    background: #fff;
  }
  .identity {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 248px;
    gap: 24px;
    margin-top: 20px;
  }
  h1 {
    font-size: 24px;
    line-height: 1.25;
    font-weight: 600;
    letter-spacing: -0.01em;
  }
  h1 small {
    font-size: 14px;
    font-weight: 400;
    letter-spacing: 0;
  }
  h1 :global(.verified) {
    width: 20px;
    height: 20px;
  }
  .headline {
    margin-top: 2px;
    font-size: 16px;
  }
  .location {
    margin-top: 8px;
    color: var(--dim);
  }
  .counts {
    color: var(--dim);
  }
  .mutual {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 12px;
    color: var(--dim);
    font-size: 13px;
  }
  .mutual span {
    display: flex;
  }
  .mutual .avatar {
    display: grid;
    border: 2px solid #fff;
  }
  .mutual .avatar + .avatar {
    margin-left: -10px;
  }
  .affiliation {
    display: grid;
    align-content: start;
    gap: 12px;
  }
  .affiliation button {
    gap: 8px;
    line-height: 1.3;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 16px;
  }
  .pill {
    justify-content: center;
    gap: 6px;
    min-height: 32px;
    padding: 4px 16px;
    border: 1px solid #404040;
    border-radius: 16px;
    font-size: 16px;
    line-height: 1.25;
    color: #404040;
    transition: background 0.15s;
  }
  .pill:hover {
    color: #191919;
    background: #f3f3f3;
    box-shadow: inset 0 0 0 1px #404040;
  }
  .blue {
    color: var(--blue);
    border-color: var(--blue);
  }
  .blue:hover {
    color: #004182;
    background: #ebf4fd;
    box-shadow: inset 0 0 0 1px var(--blue);
  }
  .primary {
    color: #fff;
    background: var(--blue);
    border-color: var(--blue);
  }
  .primary:hover {
    color: #fff;
    background: #004182;
    box-shadow: none;
  }
  [popovertarget="open-to"] {
    anchor-name: --open-to;
  }
  #open-to {
    position-anchor: --open-to;
  }
  [popovertarget="more-menu"] {
    anchor-name: --more;
  }
  #more-menu {
    position-anchor: --more;
  }
  [popover] {
    border: 0;
    border-radius: 8px;
    background: #fff;
    color: inherit;
    box-shadow:
      0 0 0 1px rgb(0 0 0 / 0.1),
      0 6px 16px rgb(0 0 0 / 0.18);
  }
  .menu {
    inset: auto;
    position-area: bottom span-right;
    margin: 6px 0;
    padding: 6px 0;
    min-width: 220px;
  }
  .menu > * {
    display: flex;
    gap: 12px;
    width: 100%;
    padding: 9px 16px;
    color: #404040;
  }
  .menu > button:hover {
    background: #f3f3f3;
    color: #191919;
  }
  .info {
    width: min(480px, 100% - 32px);
    padding: 24px;
  }
  .info::backdrop {
    background: rgb(0 0 0 / 0.5);
  }
  .info p {
    margin-top: 16px;
  }
  .round {
    float: right;
    margin: -4px -4px 0 0;
    padding: 4px;
    border-radius: 50%;
  }
  .round:hover {
    background: #f3f3f3;
    color: inherit;
  }

  .viktor {
    border-color: #cfc4f5;
    background: #faf8ff;
  }
  .viktor h2 {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .viktor h2 img {
    width: 28px;
  }
  .viktor > p {
    margin-top: 10px;
    font-size: 16px;
  }
  .viktor .link {
    color: #5a3fd1;
  }
  .facts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 24px;
    margin-top: 16px;
  }
  .facts > div {
    display: flex;
    gap: 10px;
    line-height: 1.35;
  }
  .facts small {
    display: block;
    margin-top: 2px;
  }
  .tag {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 600;
    color: #5a3fd1;
  }
  .tag img {
    width: 18px;
  }
  mark {
    padding: 1px 0;
    background: #e4dcff;
    color: inherit;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }

  h2 + p {
    margin-top: 8px;
  }
  .posts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    margin-top: 16px;
  }
  .one {
    grid-template-columns: 1fr;
  }
  .post {
    display: flex;
    flex-direction: column;
    padding: 14px 16px 12px;
    border: 1px solid var(--line);
    border-radius: 8px;
    scroll-margin-top: 162px;
  }
  .why {
    border-color: #a996f0;
    box-shadow: inset 0 0 0 1px #a996f0;
  }
  .why .tag {
    margin: -14px -16px 14px;
    padding: 8px 16px;
    background: #f3efff;
    border-radius: 8px 8px 0 0;
  }
  .author {
    display: flex;
    gap: 8px;
    line-height: 1.3;
  }
  .author small {
    display: block;
    margin-top: 1px;
  }
  .author :global(svg:not(.verified)) {
    vertical-align: -2px;
  }
  .post p {
    margin: 12px 0 16px;
  }
  .counters {
    display: flex;
    align-items: center;
    gap: 18px;
    margin-top: auto;
    color: var(--dim);
  }
  .counters > :not(.reactions) {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 28px;
    font-weight: 400;
  }
  .counters .liked {
    color: var(--blue);
    font-weight: 600;
  }
  .reactions {
    display: flex;
    margin-left: auto;
  }
  .reactions i {
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    border: 1px solid #fff;
    border-radius: 50%;
    background: #378fe9;
    color: #fff;
  }
  .reactions i + i {
    margin-left: -4px;
  }
  .reactions .love {
    background: #df704d;
  }
  .all {
    display: flex;
    justify-content: center;
    gap: 6px;
    width: calc(100% + 48px);
    margin: 24px -24px -24px;
    padding: 12px;
    border-top: 1px solid var(--line);
    font-size: 16px;
    color: #404040;
  }
  .all:hover {
    background: #f3f3f3;
    color: #191919;
  }
  .all:focus-visible {
    outline-offset: -3px;
  }

  .row {
    display: flex;
    gap: 8px;
    margin-top: 16px;
  }
  .row > div {
    flex: 1;
    min-width: 0;
  }
  .row b {
    font-size: 16px;
    line-height: 1.3;
  }
  .row + .row {
    padding-top: 16px;
    border-top: 1px solid var(--line);
  }
  .row p {
    margin-top: 8px;
  }
  .present {
    float: right;
    padding: 0 4px;
    border-radius: 4px;
    background: #dcf4f8;
    font-size: 12px;
    font-weight: 600;
    line-height: 18px;
  }
  .gem {
    display: flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
  }
  .skill {
    margin-top: 16px;
  }
  .skill + .skill {
    padding-top: 16px;
    border-top: 1px solid var(--line);
  }
  .skill b {
    font-size: 16px;
  }
  .skill div {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
  }
  .skill :global(svg:not(.logo)) {
    width: 24px;
    color: var(--dim);
  }

  aside article {
    padding-right: 0;
  }
  .person {
    display: flex;
    gap: 8px;
    margin-top: 16px;
    line-height: 1.35;
  }
  .person > div {
    flex: 1;
    min-width: 0;
    padding-right: 20px;
  }
  .person + .person {
    padding-top: 14px;
    border-top: 1px solid var(--line);
  }
  .person :is(.name, b) {
    font-size: 16px;
  }
  .name:hover {
    text-decoration: underline;
  }
  .person .pill {
    margin-top: 8px;
  }

  .dock {
    position: fixed;
    right: 16px;
    bottom: 0;
    z-index: 2;
    display: flex;
    flex-direction: column;
    width: 288px;
    background: #fff;
    border-radius: 8px 8px 0 0;
    box-shadow:
      0 0 0 1px rgb(0 0 0 / 0.1),
      0 2px 8px rgb(0 0 0 / 0.14);
  }
  .dock.open {
    width: 336px;
    height: min(480px, 100% - 70px);
  }
  .bar {
    gap: 8px;
    padding: 7px 12px;
    border-radius: 8px 8px 0 0;
    font-size: 14px;
  }
  .bar:hover {
    background: #f3f3f3;
    color: inherit;
  }
  .bar :global(svg) {
    margin-left: auto;
  }
  .with {
    padding: 10px 16px;
    border-block: 1px solid var(--line);
    line-height: 1.35;
  }
  .with small {
    display: block;
  }
  .thread {
    flex: 1;
    overflow: auto;
    padding: 0 16px 16px;
    overflow-wrap: anywhere;
  }
  .message {
    display: flex;
    gap: 8px;
    margin-top: 16px;
  }
  .thread p {
    margin-top: 16px;
  }
  .reply {
    display: flex;
    justify-content: flex-end;
    padding: 8px 12px;
    border-top: 1px solid var(--line);
  }

  @media (max-width: 900px), (pointer: coarse) {
    nav button,
    .pill,
    .bar,
    .menu > button,
    .affiliation button {
      min-height: 44px;
    }
    .pill {
      border-radius: 22px;
    }
    .round {
      padding: 10px;
    }
    /* These keep their size and get a 44px touch area around them. */
    :is(.in, .link, .name, .exit button, .counters button) {
      position: relative;
    }
    :is(.in, .link, .name, .exit button, .counters button)::after {
      content: "";
      position: absolute;
      inset: -12px -6px;
    }
    .exit button::after {
      inset: -9px -6px -17px;
    }
  }
  @media (max-width: 1180px) {
    .wide {
      display: none;
    }
    nav > * {
      min-width: 74px;
    }
  }
  @media (max-width: 1000px) {
    .search,
    .me {
      display: none;
    }
    .layout {
      grid-template-columns: minmax(0, 1fr) 272px;
      gap: 16px;
      width: calc(100% - 32px);
    }
    .posts,
    .facts,
    .identity {
      grid-template-columns: 1fr;
    }
    .facts {
      gap: 14px;
    }
    .affiliation {
      display: none;
    }
  }
  @media (max-width: 760px) {
    header {
      padding: 0 16px;
      justify-content: space-between;
    }
    nav {
      display: none;
    }
    .layout {
      display: block;
      width: 100%;
      padding: 0 0 60px;
    }
    article,
    .viktor {
      padding: 16px;
      border-inline: 0;
      border-radius: 0;
    }
    .intro {
      padding: 0;
    }
    .bio {
      padding: 0 16px 16px;
    }
    .portrait {
      width: 112px;
      height: 112px;
      margin-top: -62px;
    }
    .portrait .avatar {
      width: 104px !important;
      height: 104px !important;
    }
    .identity {
      margin-top: 12px;
    }
    .all {
      width: calc(100% + 32px);
      margin: 16px -16px -16px;
    }
    .dock:not(.open) {
      display: none;
    }
    .dock.open {
      right: 0;
      width: 100%;
    }
  }
</style>
