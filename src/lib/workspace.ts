import { team, type Employee } from "../../convex/team";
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
export type Post = {
  from: Member;
  text: string;
  time: string;
  room: string;
  // Working days ago. Left out for today.
  day?: number;
  // A reply under Sam's launch post.
  thread?: boolean;
};
export function dayLabel(ago = 0) {
  if (!ago) return "Today";
  const date = new Date();
  while (ago) {
    date.setDate(date.getDate() - 1);
    if (date.getDay() % 6) ago--;
  }
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}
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
export const posts: Post[] = [
  ...earlier,
  {
    room: "general",
    thread: true,
    from: "Alex",
    time: "10:17 AM",
    text: "If two of us know the same person, who sends it?",
  },
  {
    room: "general",
    thread: true,
    from: "Sam",
    time: "10:18 AM",
    text: "Just one of you. We give it to the person with the closer connection.",
  },
  {
    room: "general",
    thread: true,
    from: "Aisha",
    time: "10:21 AM",
    text: "What if they work somewhere that already uses us? I’d hate to pitch my own customer.",
  },
  {
    room: "general",
    thread: true,
    from: "Hugo",
    time: "10:22 AM",
    text: "Viktor checks the customer list first, and I’ve just cleaned it up.",
  },
  {
    room: "#sales",
    from: "Leo",
    time: "10:26 AM",
    text: "Do we take over the thread when someone asks for a demo?",
  },
  {
    room: "#sales",
    from: "Sam",
    time: "10:31 AM",
    text: "No, let the person who knows them reply. I’ll take the call once it’s booked.",
  },
  {
    room: "#sales",
    from: "Nina",
    time: "10:34 AM",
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
  },
  { room: "#product", from: "Nina", time: "9:27 AM", text: "perfect, ty!" },
  {
    room: "#wins",
    from: "Sam",
    time: "9:40 AM",
    text: "Metric just signed! The original intro came from someone who used to work with Oliver.",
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
    text: "yes pls. oat flat white if you’re ordering",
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
    time: "10:21 AM",
    text: "You worked with Maya at Brightside, right? I only know her from a workshop.",
  },
  {
    room: "Leo:Nina",
    from: "Nina",
    time: "10:22 AM",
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
