import { team, type Employee } from "../../convex/team";

export const people = { ...team, Sam: "Sam Lee" };
export type Member = keyof typeof people;
export const color: Record<string, string> = {
  Leo: "#1f7a99",
  Alex: "#7356bf",
  Sam: "#d9534f",
};
export type Post = {
  id: string;
  from: Member | "dm";
  text: string;
  time: string;
  room: string;
  reactions?: Record<string, Member[]>;
  /** Message this one replies to. "launch" is Sam’s post in #general. */
  parent?: string;
  /** A thread reply that was also sent to the channel. */
  also?: boolean;
  /** When it was posted, for messages added during the demo. */
  at?: number;
  /** The booked prospect this post is about. */
  lead?: string;
};
/** What each person writes back the first time you message them. */
export const answers: Record<Member, string> = {
  Nina: "in a call rn, will read this properly after",
  Leo: "On a call. I’ll get back to you when I’m out.",
  Alex: "Saw this! Let me finish something and I’ll reply.",
  Sam: "With a customer right now. I’ll write back after.",
};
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
export const time = (ms = Date.now()) =>
  new Date(ms).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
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
    body: "Check the shared inbox before contacting a prospect. The teammate who knows them owns the conversation. When they ask to see Viktor, the teammate can share Sam’s booking link. Once booked, Sam takes the call. Don’t put private notes in this channel.",
  },
  {
    room: "#product",
    name: "Weekly report · Sample brief",
    body: "Use the last seven days of campaign data. Compare spend and signups with the previous week. Include the biggest change, one possible explanation, and a question for the client. Flag missing data rather than estimating.",
  },
];
const seeds: Omit<Post, "id">[] = [
  {
    room: "general",
    parent: "launch",
    from: "Alex",
    time: "10:17 AM",
    text: "If two of us know the same person, who sends it?",
  },
  {
    room: "general",
    parent: "launch",
    reactions: { "👍": ["Alex", "Leo"] },
    from: "Sam",
    time: "10:18 AM",
    text: "Just one of you. We give it to the person with the closer connection.",
  },
  {
    room: "#sales",
    from: "Leo",
    time: "9:06 AM",
    text: "Do we take over the thread when someone asks for a demo?",
  },
  {
    room: "#sales",
    from: "Sam",
    time: "9:11 AM",
    text: "No, let the person who knows them reply. I’ll take the call once it’s booked.",
  },
  {
    room: "#sales",
    from: "Nina",
    time: "9:14 AM",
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
    time: "9:31 AM",
    text: "You worked with Maya at Brightside, right? I only know her from a workshop.",
  },
  {
    room: "Leo:Nina",
    from: "Nina",
    time: "9:32 AM",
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
];
export const posts: Post[] = seeds.map((post, i) => ({ id: "p" + i, ...post }));
