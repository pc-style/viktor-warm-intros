import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import { team, type Employee } from "../../convex/team";
import { day, storyStart } from "../../convex/time";
import { staff } from "../../convex/world/staff";
import { earlier, today } from "./messages";

export const people = { ...team, Sam: "Sam Lee" };
export type Member = keyof typeof people;
export const profiles: Record<
  Member,
  { role: string; city: string; joined: string }
> = {
  ...staff,
  Sam: { role: "Sales Lead", city: "London", joined: "July 2023" },
};
const tints = [
  "#2f6b4f",
  "#8a3f5e",
  "#7a5a1e",
  "#3d5a99",
  "#8c4a2f",
  "#4b6472",
  "#744a8c",
  "#5a6b2a",
  "#9a3b3b",
  "#2b5f8a",
  "#6b5b4b",
];
export const color: Record<string, string> = {
  ...Object.fromEntries(
    Object.keys(people).map((name, i) => [name, tints[i % tints.length]]),
  ),
  Leo: "#1f7a99",
  Alex: "#7356bf",
  Sam: "#d9534f",
};
export type Post = {
  id: string;
  from: Member | "dm";
  text: string;
  /** Demo time. */
  at: number;
  room: string;
  reactions?: Record<string, Member[]>;
  /** Its replies outlived it, so the thread keeps this in its place. */
  deleted?: boolean;
  /** Message this one replies to. "launch" is Sam’s post in #general. */
  parent?: string;
  /** A thread reply that was also sent to the channel. */
  also?: boolean;
  /** The booked prospect this post is about. */
  lead?: string;
  /** The weekly recap’s table. */
  board?: Timeline["posts"][number]["board"];
};
export type Timeline = NonNullable<
  NonNullable<FunctionReturnType<typeof api.intros.view>>["timeline"]
>;
/** A scripted post. Its day counts working days back from the day the story starts. */
export type Seed = Omit<Post, "id" | "at"> & { time: string; day?: number };
function seeded(time: string, ago = 0) {
  const [, h, m, half] = time.match(/(\d+):(\d+) (.)/)!;
  let date = Math.floor(storyStart / day);
  while (ago) if (new Date(--date * day).getUTCDay() % 6) ago--;
  return (
    date * day + (((+h % 12) + (half === "P" ? 12 : 0)) * 60 + +m) * 60000
  );
}
export const launched = seeded("10:14 AM");
export const channels = ["general", "#sales", "#product", "#wins", "#random"];
export const rooms = [...channels, ...Object.keys(people), "dm"];
export const title = (room: string) =>
  room === "general"
    ? "#general"
    : room === "dm"
      ? "Viktor"
      : (people[room as Member] ?? room);
export const roomKey = (room: string, employee: Employee) =>
  channels.includes(room) ? room : [employee, room].sort().join(":");
// Sam's calendar is in London, so everyone reads the same time wherever they are.
export const callTime = (ms: number) =>
  new Date(ms).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Europe/London",
  }) + " London time";
export const documents = [
  {
    room: "general",
    name: "Warm intros · Employee FAQ",
    body: "Connect from #general. Viktor previews each introduction in your DMs. Skip a person, keep the conversation private, or pause your queue. After the first message you decide what goes out. Sam handles calls and tracks commissions when a referral becomes a customer.",
  },
  {
    room: "#sales",
    name: "Referral handoff notes",
    body: "Check the Sales inbox before contacting a prospect. The teammate who knows them owns the conversation. When they ask to see Viktor, the teammate can share Sam’s booking link. Once booked, Sam takes the call. Don’t put private notes in this channel.",
  },
  {
    room: "#product",
    name: "Weekly report · Sample brief",
    body: "Use the last seven days of campaign data. Compare spend and signups with the previous week. Include the biggest change, one possible explanation, and a question for the client. Flag missing data rather than estimating.",
  },
];
const seeds: Seed[] = [
  ...earlier,
  {
    room: "general",
    parent: "launch",
    from: "Alex",
    time: "10:16 AM",
    text: "If two of us know the same person, who sends it?",
  },
  {
    room: "general",
    parent: "launch",
    reactions: { "👍": ["Alex", "Leo"] },
    from: "Sam",
    time: "10:17 AM",
    text: "Just one of you. We give it to the person with the closer connection.",
  },
  {
    room: "general",
    parent: "launch",
    from: "Aisha",
    time: "10:18 AM",
    text: "What if they work somewhere that already uses us? I’d hate to pitch my own customer.",
  },
  {
    room: "general",
    parent: "launch",
    from: "Hugo",
    time: "10:19 AM",
    text: "Viktor checks the customer list first, and I’ve just cleaned it up.",
  },
  {
    room: "#sales",
    from: "Leo",
    time: "10:16 AM",
    text: "Do we take over the thread when someone asks for a demo?",
  },
  {
    room: "#sales",
    from: "Sam",
    time: "10:17 AM",
    text: "No, let the person who knows them reply. I’ll take the call once it’s booked.",
  },
  {
    room: "#sales",
    from: "Nina",
    time: "10:19 AM",
    text: "got it. i’ll keep the conversation on linkedin then",
  },
  {
    room: "#product",
    from: "Nina",
    time: "9:23 AM",
    text: "anyone have a clean example of a Friday report? no customer data please",
  },
  {
    room: "#product",
    from: "Alex",
    time: "9:26 AM",
    text: "Dropped the sample brief in Files. All dummy numbers.",
    reactions: { "🙌": ["Nina"] },
  },
  { room: "#product", from: "Nina", time: "9:27 AM", text: "perfect, ty!" },
  {
    room: "#wins",
    from: "Sam",
    time: "9:40 AM",
    text: "Metric just signed! The original intro came from someone who used to work with Oliver.",
    reactions: { "🎉": ["Leo", "Alex", "Nina"], "🔥": ["Leo"] },
  },
  {
    room: "#wins",
    from: "Leo",
    time: "9:44 AM",
    text: "That was a good call. They brought their own template and we used a blank copy.",
  },
  {
    room: "#wins",
    from: "Alex",
    time: "9:46 AM",
    text: "Nice. Taking Metric off my list.",
  },
  {
    room: "#random",
    from: "Alex",
    time: "8:51 AM",
    text: "Coffee before standup? Trying the place by the station.",
  },
  {
    room: "#random",
    from: "Nina",
    time: "8:52 AM",
    text: "yes pls",
  },
  {
    room: "#random",
    from: "Nina",
    time: "8:52 AM",
    text: "oat flat white if you’re ordering",
    reactions: { "☕": ["Alex"] },
  },
  {
    room: "#random",
    from: "Leo",
    time: "8:56 AM",
    text: "I’ll meet you outside in five.",
  },
  {
    room: "Leo:Nina",
    from: "Leo",
    time: "10:17 AM",
    text: "You worked with Maya at Brightside, right? I only know her from a workshop.",
  },
  {
    room: "Leo:Nina",
    from: "Nina",
    time: "10:18 AM",
    text: "yeah! we used to sit next to each other",
  },
  {
    room: "Alex:Nina",
    from: "Alex",
    time: "9:28 AM",
    text: "Found the brief? I can make a copy.",
  },
  {
    room: "Alex:Leo",
    from: "Leo",
    time: "9:47 AM",
    text: "Thanks for the heads-up on Metric. I’ve updated the notes.",
  },
  ...Object.keys(team).map((name) => ({
    room: `${name}:Sam`,
    from: "Sam" as const,
    time: "10:11 AM",
    text: `Hey ${name}, posting the referral details in #general in a minute. Let me know if anything’s unclear.`,
  })),
  ...today,
];
export const posts: Post[] = seeds.map(({ time, day, ...post }, i) => ({
  id: "p" + i,
  at: seeded(time, day),
  ...post,
}));
