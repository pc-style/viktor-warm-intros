import { coworkers } from "./world/voices.ts";

// Fictional, opt-in examples. Never learn style from someone else's messages.
export const voices: Record<
  string,
  {
    samples: string[];
    invite: string;
    check: string;
    example: string;
  }
> = {
  Nina: {
    samples: [
      "hey! quick q, are you still doing those by hand?",
      "yep, happy to show you. want me to send one over?",
      "oh nice, let’s try it with a blank one first",
    ],
    invite: "Sam can show you what I mean:",
    check: "i’d try a blank copy of yours first, just to make sure.",
    example:
      "hey Maya! how are you getting those Friday updates down to one page? we’ve been using Viktor for first drafts and it made me think of you.",
  },
  Leo: {
    samples: [
      "Hi, thanks for getting back to me. Would a short walkthrough help?",
      "I’d start with one example. Which one would you pick?",
      "Good question. I’d rather check before I say yes.",
    ],
    invite: "Here’s Sam’s calendar if you’d like to compare notes:",
    check:
      "I’d want to check with a blank copy of your template before saying yes.",
    example:
      "Hi Rosa, how do you decide which quotes make the research brief? I thought of your team when I saw how Viktor groups interview notes.",
  },
  Alex: {
    samples: [
      "Quick one. What’s the slow part?",
      "Fair. Let’s try one first.",
      "Works for me. Got a sample?",
    ],
    invite: "Grab a slot with Sam:",
    check: "Worth testing. Got a blank copy we can try?",
    example:
      "Hey Ben. Still writing Monday’s shortlist by hand? Thought of you. Viktor can draft it from interview notes.",
  },
  ...coworkers,
};

export const voice = (employee: string) =>
  Object.hasOwn(voices, employee) ? voices[employee] : voices.Leo;

// How someone writes, read off their samples.
export function register(employee: string): "casual" | "blunt" | "full" {
  const { samples } = voice(employee);
  if (samples.every((s) => /^\p{Ll}/u.test(s))) return "casual";
  return samples.every((s) => s.length < 40) ? "blunt" : "full";
}

export function opening(
  employee: string,
  first: string,
  question: string,
  task: string,
  shared?: string,
  variant: "question" | "example" = "question",
) {
  const q = question[0].toLowerCase() + question.slice(1);
  const style = register(employee);
  const memory = shared ? ` reminded me of ${shared}.` : "";
  if (style === "casual")
    return variant === "example"
      ? `hey ${first}! we built Viktor to help ${task}. ${q}`
      : `hey ${first}! ${q}${memory} want to see a first draft from Viktor?`;
  const sentence = question[0].toUpperCase() + question.slice(1);
  if (style === "blunt")
    return (
      `Hey ${first}. ` +
      (variant === "question"
        ? `${sentence} Want to see Viktor ${task}?`
        : `We can ${task} at Viktor. ${sentence}`)
    );
  return (
    `Hi ${first}, ` +
    (variant === "question"
      ? `${q} Would it help if Viktor could ${task}?`
      : `I’m at Viktor now. We can ${task}. ${sentence}`)
  );
}
