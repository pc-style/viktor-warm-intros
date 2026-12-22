import { calendar } from "./conversation";

// How each fictional prospect answers on the simulated LinkedIn. replies.ts turns
// this into a prompt. The script is what they say when the model is unavailable.
export type Persona = {
  mood: string;
  busy: string;
  style: string;
  objections: string[];
  outcome: string;
  // Real milliseconds from the sent receipt, compressed for the demo.
  delay: { first: number; later: number; booking: number };
  script: { first: string; second: string };
};

const people: Record<string, Persona | null> = {
  maya: {
    mood: "Warm and curious. Likes a new tool if it gives her Friday back.",
    busy: "Between client calls, phone in hand. Answers fast and briefly.",
    style:
      "All lowercase, no greeting, contractions, an occasional “haha” or “yep”.",
    objections: [
      "It has to work with Northline’s own one-page report template.",
      "Clients notice when an update sounds generic.",
    ],
    outcome:
      "Says yes easily. Asks about the template first, then asks for a call once that is answered.",
    delay: { first: 22000, later: 27000, booking: 38000 },
    script: {
      first:
        "haha still by hand, every Friday. we’re down to one page now though. can it use our own template? happy to take a look",
      second:
        "sounds good. the bit where we explain what changed takes longest. can we book a demo for next week?",
    },
  },
  rosa: {
    mood: "Polite and careful. Wary of AI near research participants.",
    busy: "Reads messages between interviews and thinks before she answers.",
    style: "Complete, precise sentences. No slang, emoji or exclamation marks.",
    objections: [
      "Interview notes are confidential and cannot leave the studio.",
      "Summaries tend to drop the one quote that contradicts the finding.",
    ],
    outcome:
      "Asks one pointed question at a time. Agrees to a call with Sam once she can test it on made-up notes.",
    delay: { first: 47000, later: 27000, booking: 38000 },
    script: {
      first:
        "We still group the quotes by hand, because our interview notes are confidential. Could we try a made-up example here first?",
      second:
        "A fictional study works for me. Can we schedule a call with Sam?",
    },
  },
  jo: {
    mood: "Friendly but lukewarm. Nothing is broken, so nothing is urgent.",
    busy: "Back-to-back sponsor calls. Answers late and in one go.",
    style: "Upbeat full sentences, one exclamation mark at most.",
    objections: [
      "Just hired someone to write sponsorship proposals.",
      "Sponsors want custom packages, so a generic draft costs time.",
    ],
    outcome:
      "Stays on the fence. A specific, useful answer earns a small question or a maybe. A push for a call earns a polite no.",
    delay: { first: 86000, later: 45000, booking: 60000 },
    script: {
      first:
        "Thanks for thinking of me! We just hired someone for this, so I’m not sure we need it.",
      second: "Maybe in the spring, once she’s settled in.",
    },
  },
  // Ben is buried in Monday shortlists. He reads the message and never answers.
  ben: null,
};

// Everyone else gets one of these.
const others: Persona[] = [
  {
    mood: "Pleased to hear from someone they know, and open to ideas.",
    busy: "Has a quiet moment and answers quickly.",
    style: "Lowercase and relaxed, like a text to a friend.",
    objections: ["It has to fit the way the team already works."],
    outcome: "Says yes easily. One good answer is enough to ask for a call.",
    delay: { first: 30000, later: 25000, booking: 38000 },
    script: {
      first:
        "oh nice timing, we still do most of that by hand. happy to take a look",
      second: "yeah that makes sense. can we set up a call for next week?",
    },
  },
  {
    mood: "Interested, but checks the details before agreeing to anything.",
    busy: "Answers between meetings.",
    style: "Short, complete sentences. Direct, never rude.",
    objections: [
      "Needs to know what it would see of the company’s files.",
      "Has been burned by a tool that took weeks to set up.",
    ],
    outcome:
      "Asks one or two pointed questions. Agrees to a call after a straight answer.",
    delay: { first: 50000, later: 35000, booking: 45000 },
    script: {
      first:
        "We do that by hand for now. What would it need access to on our side before we could try it?",
      second: "A made-up example works for me. Can we schedule a call?",
    },
  },
  {
    mood: "Friendly but lukewarm. The current process is good enough.",
    busy: "Swamped this month. Answers when there is a gap.",
    style: "Casual full sentences, a little rushed.",
    objections: ["The team has a process that mostly works."],
    outcome:
      "Stays on the fence. A useful answer earns a maybe. A push for a call earns a polite no.",
    delay: { first: 80000, later: 45000, booking: 60000 },
    script: {
      first:
        "Good to hear from you! What we have mostly works, so I’m not sure we need it.",
      second: "Maybe in the new year, when things calm down.",
    },
  },
];

export function persona(id: string) {
  if (Object.hasOwn(people, id)) return people[id];
  const sum = [...id].reduce((n, ch) => n + ch.charCodeAt(0), 0);
  return others[sum % others.length];
}

const goodbye = /\b(?:goodbye|leave it there|won['’]t bother|never mind)\b/i;

// turn is the number of messages before the one just sent. Undefined means no answer
// is coming: they never answer, the sender closed the conversation, or it has run long.
export function replyDelay(id: string, turn: number, body: string) {
  const delay = persona(id)?.delay;
  if (!delay || turn > 6 || goodbye.test(body)) return;
  if (body.includes(calendar)) return delay.booking;
  return turn ? delay.later : delay.first;
}

export type Move = "reply" | "meet" | "pass" | "book" | "ignore";
export function scripted(
  { script }: Persona,
  turn: number,
  body: string,
): { move: Move; text: string } {
  if (!turn) return { move: "reply", text: script.first };
  if (body.includes(calendar)) return { move: "book", text: "" };
  if (
    turn === 2 &&
    /\b(template|blank|section|test|example|made-up|dummy|fictional)\b/i.test(
      body,
    )
  )
    return { move: "reply", text: script.second };
  return { move: "ignore", text: "" };
}

// How a move reaches the thread: null books the call, undefined sends nothing.
export const textOf = ({ move, text }: { move: Move; text: string }) =>
  move === "ignore" ? undefined : move === "book" ? null : text;
