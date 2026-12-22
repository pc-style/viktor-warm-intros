import { register, voice } from "./voice.ts";
import type { Infer } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { intent } from "./schema";
import type { Suggestion } from "./assistant";

export const calendar = "https://cal.com/viktor/sam";
export const handoff = (employee: string) =>
  ` ${voice(employee).invite} ${calendar}`;
const normalize = (s: string) =>
  s.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();
const optOut =
  /\b(unsubscribe|opt[ -]?out|leave me alone|(?:remove|take|get|keep) (?:me|us|my (?:email|name|number|address)) (?:off|from|out)|remove (?:me|us)\b|no (?:more|further) (?:messages?|outreach|contact|emails?|follow.ups?)|(?:do not|don't|dont|never|quit|stop) (?:contact|messag|send|writ|reach|follow|email|text|ping|call)(?:\w*)\b|stop (?:this|these|the messages))\b|(?:^|\bplease |[.!?,] )(?:stop|stop it)(?:$|[.,!?;]| (?:please|thanks|now|thank you)\b)/;
const decline =
  /\b(no[, ]+thank(?:s| you)(?! needed)|not interested|(?:i|we)(?:'ll| will| am going to|'m going to) pass(?! (?:it|this) (?:on|along|to))|not for (?:me|us)|count me out|already use viktor)\b|^(?:no|nope|pass)[.! ]*$/;
const schedule =
  /\b(?:schedule|set ?up|set-up|book|grab|arrange|have|do|want|love|see|join|request|hop on|get|find|jump on|organize) (?:a |an |the |some |quick |short |intro |video |product |another |live |\d+[- ]minute )*(?:call|demo|meeting|chat|walkthrough|time|slot)\b|\b(?:let'?s (?:talk|chat|meet|book|call|do a call)|(?:can|could|should|shall) (?:we|i|u|you) (?!(?:\w+ ){0,3}(?:skip|avoid|cancel|drop|not|without|instead)\b)(?:\w+ ){0,4}(?:a|the|that|this|quick|short) (?:\w+ )?(?:call|demo|meeting|chat)|when (?:are you|is sam) (?:free|available)|what times? (?:work|are|can)|(?:happy|glad|open|keen) to (?:talk|chat|meet)|(?:then|so|and|yes|ok|okay|sure|yeah),? (?:we|i) (?:can|could) (?:talk|chat|meet)|(?:up|open) for a (?:call|chat|demo)|open to a (?:call|chat|demo)|walk (?:me|us) through|your availability|got time to|can we (?:talk|meet|chat))\b/;
const link =
  /\b(?:re[ -]?)?(?:send|share|drop|give|forward|have|get) (?:me |us )?(?:the |a |your |sam's )?(?:booking |calendar |cal |scheduling )?(?:link|calendar|invite|availability)\b/;
const resource =
  /\b(?:case stud(?:y|ies)|article|blog|docs?|documentation|(?:web)?site|recording|report|sample|example|video|deck|brochure|pricing page|whitepaper|guide|product page)\b/;
const signal =
  /\b(?:(?:i am |i'm |we're |we are |sounds? |very )?interested|happy to (?:take a look|see|try)|show (?:me|us)|(?:would|'d) love to (?:see|try|chat)|let's try|sounds (?:great|good)|count me in|i'm in|i'd like to try)\b/;
const hesitation =
  /\b(?:why switch|not convinced|already (?:use|do|have)|not sure|skeptical|maybe later|not ready|hold off|not now|just curious|only if|not yet|not looking|not a good time)\b/;
const privacy =
  /\b(?:privacy|confidential|security|gdpr|pii|names?|data|access|stor(?:e|ed|age)|retention|anonymi[sz]ed|permissions?|residency|(?:stays?|kept|leaves?|remains?) (?:\w+ ){0,4}(?:systems?|servers?|studio|company|network))\b/;
// "How much do the drafts change?" isn't about money.
// "Pricing tiers" is usually part of their own proposal, not a question about ours.
const pricing =
  /\b(?:costs?|price|prices|your pricing|pricing(?! (?:tiers?|tables?|sections?|sheets?)\b)|charges?|subscription|how much(?=\s*(?:$|[?.!,])| (?:is|are|for|per|would (?:it|this|that) be)\b|[^.?!]*\b(?:pay|spend on (?:it|this|viktor)|(?:per|a|each) (?:month|year|seat|user))\b)|discount|budget|trial|fees?|free plan|paid plan|is (?:this|it) free)\b/;

// Asks what the sender gains, such as "do you get a bonus?" or "what's in it for you?".
const bonus = [
  /\b(?:you|u)(?:'re)? (?:\w+ )?(?:get|getting|being|be) (?:\w+ )?(?:paid|rewarded)\b/,
  /\b(?:are (?:you|u)|you're|you are) (?:\w+ )?(?:paid|rewarded|incentivi[sz]ed|sponsored)\b/,
  /\b(?:you|u)(?:'re)? (?:\w+ )?(?:get|getting|earn|earning|make|making|receive|receiving|take|taking|on) (?:(?:a|an|the|any|some|your|nice|little|big|sales|cash|referral|sign-?up) )*(?:bonus|commission|kickback|cut|incentive|reward|(?:referral|finder's) fee)s?\b/,
  /\b(?:you|u) (?:\w+ ){0,2}(?:get|getting|gain|earn|earning|make|making) (?:(?:any |some )?(?:money|cash)\b|(?:anything|something) (?:out of|from|for|if|off)\b)/,
  /\b(?:you|u) (?:\w+ )?(?:get|getting|gain|earn|earning|make|making|benefit|profit) (?:if (?:i|we)|(?:out of|from|for|off) (?:this|it|me|us|that|sending|referring|introducing))\b/,
  /\byou\b.{0,30}\b(?:for|on) commission\b/,
  /\bin (?:it|this) for (?:you|u)\b|\byour (?:cut|commission|bonus|incentive)\b|\b(?:bonus|commission|kickback|reward|thank.you|perk|payout|prize|gift)s? (?:\w+ )?for (?:you|u)\b/,
  /\b(?:they|viktor|company|anyone|someone|somebody|who|who's|boss|sam)\b.{0,12}\b(?:pay|reward)(?:s|ing)? you\b(?! back)/,
  /\b(?:this|it|that) (?:earn|pay)s? you\b(?! back)/,
  /\b(?:this|there|it)\b.{0,15}\b(?:referral (?:bonus|fee|link|scheme|thing|deal)|kickback|sponsored|paid (?:message|post|promo|intro)|commission (?:in|on|for) (?:this|it|you))/,
];
// The same words about their own work or the product.
const unrelated =
  /\b(?:paid|bonus|commissions?|money|cash|cut) (?:plans?|media|search|social|ads?|tiers?|versions?|tools?|or free|reports?|statements?|data|tracking|calculations?|payouts?|sheets?|of the)\b|\b(?:something|anything) for (?:our|my)\b/;
const asksAboutBonus = (clause: string) =>
  !unrelated.test(clause) && bonus.some((pattern) => pattern.test(clause));

// TOPIC: Reading a prospect's message (intent, opt-out, unsubscribe, not interested, wants a call)
// WHY: The model reads each message (read in replies.ts), because people turn a call down in
// more ways than a word list covers. An explicit "stop" never waits for it: the rules close the
// thread at once. The rules also decide when the model is off or fails.
// Pass `read`, the model's answer, whenever the message has one.
export function decision(
  raw: string,
  sent = false,
  previous = "",
  read?: Infer<typeof intent>,
) {
  const ruled = rules(raw, sent, previous);
  if (!read || ruled.closed === "Opted out") return ruled;
  const plain = ["meeting", "closed", "question", "hesitation", "resource"];
  const topic = read.closed
    ? "closed"
    : !plain.includes(ruled.topic)
      ? ruled.topic
      : read.offer
        ? "meeting"
        : ["meeting", "closed"].includes(ruled.topic)
          ? "question"
          : ruled.topic;
  return { ...ruled, ...read, topic };
}
// An explicit stop always wins. Only carry context across consecutive incoming messages.
function rules(raw: string, sent: boolean, previous: string) {
  const offered = !!previous && classify(previous, sent, false).offer;
  const whole = classify(raw, sent, offered);
  const clauses = normalize(raw).split(
    /[.?!,]+\s*|\s+(?:and|but|also)\s+(?=(?:can|could|let|when|what|how|does|is)\b)/,
  );
  if (whole.closed || !clauses.some(asksAboutBonus)) return whole;
  // "Do you get paid if I book a call?" asks for neither a call nor a price.
  const rest = clauses.filter((c) => !asksAboutBonus(c)).join(". ");
  const other = classify(rest, sent, offered);
  return { ...other, topic: "bonus", offer: other.call };
}
function classify(raw: string, sent: boolean, previousOffer: boolean) {
  const text = normalize(raw);
  const stop = optOut.test(text);
  const clauses = text
    .split(/\s+(?:but|however|instead)\s+|[.!?]+\s*/)
    .filter(Boolean);
  const renewed = clauses.some(
    (c) =>
      !decline.test(c) &&
      schedule.test(c) &&
      !/(?:don't|not |no |never )/.test(c),
  );
  const closed = stop
    ? "Opted out"
    : decline.test(text) && !renewed
      ? "Not interested"
      : null;
  const booked =
    /\b(?:already booked|(?:booked|scheduled) (?:a |the |my )?(?:call|meeting|slot|time|demo)|(?:call|demo|meeting) (?:scheduled|booked)|on (?:your|sam's) calendar already)\b/.test(
      text,
    );
  const negative =
    /\b(?:no (?:calls?|meetings?|demo|need|thanks)|not (?:ready|now|yet|looking)|without (?:a |the )?(?:call|meeting)|never|don't|dont|do not|can't|cannot|rather not|wouldn't|instead of|avoid|not to|not a good time|not up for|not going to)\b/.test(
      text.replace(/no thanks needed/g, ""),
    );
  const secure = privacy.test(text.replace(/early access/g, ""));
  const price = pricing.test(text);
  const resending =
    /\b(?:re[ -]?send|again|lost|expired|another link)\b/.test(text) &&
    /\b(?:link|calendar|invite)\b/.test(text);
  const explicit =
    schedule.test(text) ||
    ((link.test(text) || resending) && !resource.test(text));
  const continuation =
    previousOffer &&
    /\b(?:works for (?:me|us)|works well|monday|tuesday|wednesday|thursday|friday|next week|tomorrow|afternoon|morning)\b/.test(
      text,
    );
  // Asking to see one. "A blank example tells us nothing" isn't.
  const sample =
    /\b(?:show|send|share|see|give|try|have|got|just|need|want)\b[^.?!]{0,40}\b(?:example|sample|mock.up|illustration|preview)\b/.test(
      text,
    );
  const asyncOnly =
    /\b(?:in chat|in this thread|over email|by email|just here|right here|async|here instead|prefer (?:an? )?(?:email|message|text)|not (?:interested )?in (?:a )?(?:call|demo|meeting)|(?:email|text) (?:me|us) instead)\b/.test(
      text,
    );
  const tentative = hesitation.test(text);
  const open =
    !closed && !booked && !negative && !asyncOnly && (!sent || resending);
  const call: boolean =
    open &&
    (explicit ||
      /\b(?:can (?:we|you) do|how about|does|would) (?:next )?(?:monday|tuesday|wednesday|thursday|friday|tomorrow) (?:at |around |work)/.test(
        text,
      ));
  const offer: boolean =
    call ||
    (open &&
      !secure &&
      !tentative &&
      !resource.test(text) &&
      !price &&
      (signal.test(text) || continuation));
  const topic = closed
    ? "closed"
    : booked
      ? "booked"
      : secure &&
          sample &&
          /\b(?:fictional|made.up|dummy|fake|synthetic)\b/.test(text)
        ? "sample"
        : secure
          ? "privacy"
          : price
            ? "pricing"
            : sample && !call
              ? "sample"
              : /\btemplates?\b/.test(text)
                ? "template"
                : offer
                  ? "meeting"
                  : tentative || negative
                    ? "hesitation"
                    : resource.test(text)
                      ? "resource"
                      : "question";
  return { topic, offer, call, closed, resending, price, secure };
}

// What they asked besides a call. A bare "yep!" would read as a yes to these too.
export const questions = (text: string) =>
  text
    .split(/(?<=[.!?])\s+/)
    .filter(
      (s) =>
        /\?$|^(?:can|could|do|does|is|are|will|would|how|what|which|when|where|who|why)\b/i.test(
          s.trim(),
        ) && !decision(s).offer,
    );

// A made-up sample is shown once. After that, "show me on a call" is about the call.
export const unshown = (sample: string | undefined, sent: string[]) =>
  sample && sent.some((body) => body.includes(sample)) ? null : sample;
// Nobody sends the same line twice in one thread, so those go last.
export function fresh(options: string[], sent: string[], employee: string) {
  const ending = handoff(employee);
  const said = (line: string) =>
    sent.some((body) => body.includes(line.replace(ending, "")));
  return options.toSorted((a, b) => Number(said(a)) - Number(said(b)));
}
export const topicOf = (
  { topic, offer }: Pick<ReturnType<typeof decision>, "topic" | "offer">,
  sample?: string | null,
) =>
  topic === "sample" && sample === null
    ? offer
      ? "meeting"
      : "question"
    : topic;

// Every line answers first. A question back may only follow the answer.
export function replies(
  text: string,
  sent: boolean,
  employee: string,
  previous = "",
  example?: string | null,
  aboutBonus = false,
  read?: Infer<typeof intent>,
) {
  const { resending, price, secure, closed, ...intent } = decision(
    text,
    sent,
    previous,
    read,
  );
  if (closed) return [];
  const topic = aboutBonus ? "bonus" : topicOf(intent, example);
  const offer = topic === "bonus" ? intent.call : intent.offer;
  const style = voice(employee);
  const tone = register(employee);
  const asked = questions(text).length > 0;
  let lines: string[];
  switch (topic) {
    case "booked":
      lines = [
        "Thanks for letting me know. I’ll leave the call to Sam.",
        "Perfect, you’re all set with Sam then.",
        "Great, anything you want Sam to cover?",
      ];
      break;
    // Say it plainly when asked. Nothing else here may bring it up.
    case "bonus":
      lines = [
        "Yes, I get $100 if you become a customer.",
        "Yes, there’s a $100 referral bonus for me if you become a customer.",
        "Yes, $100 if you become a customer, and nothing if you only take a look.",
      ];
      break;
    case "pricing":
      lines = [
        "It’s free to start, and after that you pay for the whole team, not per person.",
        "You can start free without talking to anyone. Paid plans cover the whole workspace.",
        "Free to try first. The paid plans are shared by the whole team.",
      ];
      break;
    case "privacy":
      lines = [
        "It’s hosted, so your files would leave your systems. I’d only start with made-up ones.",
        "It doesn’t train foundation models on your files, but they’d sit on our side. Made-up ones first?",
        "I’ll ask our team if you tell me which rule you need to meet.",
      ];
      break;
    case "sample":
      lines = example
        ? [
            `A made-up example: ${example}`,
            `Here’s how I’d write it with dummy numbers: ${example}`,
            `For example, with fictional details: ${example} Is that the format you meant?`,
          ]
        : [
            "Sure, tell me which part and I’ll write up a made-up one.",
            "Happy to, with made-up details.",
            "Yes, just tell me what it should include.",
          ];
      break;
    case "meeting":
      lines = resending
        ? [
            "Of course, here it is again.",
            "Yep, sending it again.",
            "Sure, here you go.",
          ]
        : asked
          ? [
              "Not sure about that yet, so let’s check it on a call.",
              "I don’t want to guess on that one, so bring it to the call.",
              "Let me ask about that, and a call works too.",
            ]
          : tone === "casual"
            ? [
                "yep!",
                "of course, happy to set that up.",
                "sure, pick whatever time works.",
              ]
            : tone === "blunt"
              ? ["Yep.", "Sounds good.", "Sure thing."]
              : [
                  "Of course.",
                  "Yes, that works.",
                  "Happy to put you in touch.",
                ];
      break;
    case "hesitation":
      lines = /\bwhy\b/i.test(text)
        ? [
            "You don’t have to if yours already works.",
            "Only worth it if it saves you time.",
            "I’d stick with what works for you.",
          ]
        : [
            "Fair enough. Happy to leave it there.",
            "No rush at all.",
            "I’d stick with what works for you.",
          ];
      break;
    case "resource":
      lines = [
        "I’ll check what I can share here.",
        "Let me see what we have for the part you care about.",
        "I can check with the team for something relevant.",
      ];
      break;
    case "template":
      lines = [
        "You point it to your template and a few old ones, and it drafts in that.",
        "It works from your own template, so it shouldn’t look like anyone else’s.",
        "Yes, it drafts from the template you give it, and someone still reads it over.",
      ];
      break;
    default:
      lines = asked
        ? [
            "I’m not sure, so let me check and get back to you.",
            "Happy to check that for you.",
            "I don’t want to guess, so I’ll ask our team.",
          ]
        : [
            "What would you want to try first?",
            "Happy to check that for you.",
            "Would a made-up example help?",
          ];
  }
  return lines.map((line) => {
    const body =
      tone === "casual"
        ? line[0].toLowerCase() + line.slice(1).replace(/\bI\b/g, "i")
        : line;
    return (
      body +
      ((secure || topic === "bonus") && price
        ? " I’ll check pricing too."
        : "") +
      (offer ? handoff(employee) : "")
    );
  });
}

// TOPIC: When the calendar link is allowed (booking link, cal.com, too pushy)
// WHY: Only after the prospect asks for a call or shows clear interest, and only Sam's exact
// link. The server checks this on every edit and approval.
export function validCalendar(text: string, allowed: boolean) {
  const links =
    text.match(/\b(?:https?:\/\/)?(?:www\.)?cal\.com\b[^\s]*/gi) ?? [];
  return (
    !links.length ||
    (allowed &&
      links.length === 1 &&
      links[0].replace(/[.!?,)]*$/, "") === calendar)
  );
}

// The employee's side of the DM. These rules catch explicit commands before the model
// and answer from the queue whenever the model can't.
export type Contact = Pick<
  Doc<"referrals">,
  | "profile"
  | "reason"
  | "due"
  | "opener"
  | "private"
  | "blocked"
  | "revision"
  | "drafting"
  | "awaitingPreview"
  | "booked"
  | "won"
  | "source"
  | "callAt"
> & {
  status: string;
  pending: string | null;
  history: Pick<Doc<"messages">, "incoming" | "body">[];
  choices: string[];
  ending: string;
};
export type Queue = { contacts: Contact[]; paused: boolean; offset: number };

const first = (c: Contact) => c.profile.name.split(" ")[0];
const skipped = (c: Contact) => c.blocked === "Skipped";
const list = (items: string[], word = "and") =>
  [items.slice(0, -1).join(", "), ...items.slice(-1)]
    .filter(Boolean)
    .join(` ${word} `);
const words = (s: string) =>
  normalize(s)
    .replace(/'s\b/g, "")
    .replace(/[^\p{L}\p{N}']+/gu, " ")
    .trim();
const called = (c: Contact, name: string) =>
  [words(c.profile.name), words(first(c))].includes(name);
const named = (text: string, contacts: Contact[]) => {
  const has = (name: string) => ` ${text} `.includes(` ${words(name)} `);
  const full = contacts.filter((c) => has(c.profile.name));
  return contacts.filter(
    (c) =>
      full.includes(c) ||
      (has(first(c)) && !full.some((other) => first(other) === first(c))),
  );
};
const say = (text: string, person = ""): Suggestion => ({
  intent: "answer",
  person,
  text,
});

const please =
  "^(?:(?:ok|okay|hey|hi|viktor|please|pls|just|actually|yes|yeah|no|nah|can you|could you|would you|i want to|i'd like to|let's)[ ,]+)*";
const end =
  "(?=$|[.,!?;]| (?:for now|for today|today|now|again|please|pls|thanks|thank you|because|since|instead|this time)\\b)";
const queueWords =
  "(?: (?:all|everything|it|the|my|any|more|new|of|sending|outreach|intros?|introductions?|messages?|queue|again))*";
const pauseAll = RegExp(
  `${please}(?:pause|stop|halt|hold off|(?:don't|do not) send (?:anything|any|more|them))${queueWords}${end}`,
);
const resumeAll = RegExp(
  `${please}(?:resume|unpause|restart|start sending|start (?:the |my )?intros)${queueWords}${end}`,
);
const undoSkip = RegExp(
  `${please}(?:undo|unskip)(?: (?:that|this|it|the|my|last|skip))*${end}`,
);
const people: [Suggestion["intent"], RegExp][] = [
  [
    "unskip",
    RegExp(
      `${please}(?:unskip|restore|undo skipping|undo (?:the |my )?skip (?:on|for|of)|undo) (.+?)${end}`,
    ),
  ],
  [
    "unskip",
    RegExp(
      `${please}(?:bring|put|add) (.+?) back(?: (?:in|into|to|on))?(?: (?:the|my) (?:queue|list))?${end}`,
    ),
  ],
  [
    "private",
    RegExp(
      `${please}(?:keep|make|mark|hide) (.+?) (?:private|hidden|(?:from|out of) (?:the )?sales(?: inbox)?)${end}`,
    ),
  ],
  [
    "share",
    RegExp(
      `${please}(?:(?:share|unhide) (.+?) with (?:the )?sales(?: inbox| team)?|(?:make|mark) (.+?) (?:shared|visible))${end}`,
    ),
  ],
  ["skip", RegExp(`${please}(?:leave|take) (.+?) (?:out|off)${end}`)],
  [
    "skip",
    RegExp(
      `${please}(?:skip(?! to\\b)|drop|remove|leave out|(?:don't|do not|never|stop) (?:contact(?:ing)?|messag(?:e|ing)|introduc(?:e|ing)|reach(?:ing)? out to|writ(?:e|ing) to|send(?:ing)? (?:.+ )?to)) (.+?)${end}`,
    ),
  ],
];

// Only a message that is plainly a command counts. "Should I skip Jo?" is a question.
export function command(
  message: string,
  { contacts, paused }: Queue,
  focus: string,
): Suggestion | null {
  const text = normalize(message);
  if (pauseAll.test(text)) return { intent: "pause", person: "", text: "" };
  if (resumeAll.test(text)) return { intent: "resume", person: "", text: "" };
  // A bare "undo" right after a pause is more likely about the pause.
  if (
    undoSkip.test(text) &&
    (text.includes("skip") || (!paused && contacts.some(skipped)))
  )
    return { intent: "unskip", person: "", text: "" };
  for (const [intent, pattern] of people) {
    const match = pattern.exec(text);
    if (!match) continue;
    const target = words(match[1] ?? match[2]);
    const who = target
      .replace(
        /\b(?:the|my|this|that|one|person|intro|message|chat|thread|conversation|with|to|for|her|him|them|it)\b/g,
        "",
      )
      .replace(/\s+/g, " ")
      .trim();
    // "Take that out" is about the wording. Only a pronoun for a person, or "skip this",
    // means whoever the DM is showing.
    if (
      !who &&
      intent.endsWith("skip") &&
      !/\b(?:her|him|them|one|person)\b/.test(target) &&
      !/skip/.test(match[0])
    )
      continue;
    if (!who && intent === "unskip") return { intent, person: "", text: "" };
    const matches = contacts.filter((c) =>
      who ? called(c, who) : c.profile.name === focus,
    );
    if (matches.length === 1)
      return { intent, person: matches[0].profile.name, text: "" };
  }
  return null;
}

const exclusions: Record<string, (c: Contact) => string> = {
  "Existing customer": (c) => `${c.profile.company} is already a customer`,
  Competitor: (c) => `${c.profile.company} competes with us`,
  Student: () => "they’re still a student",
  "Outside target role": () => "not in a leadership or sales role",
  "Hold · unverified company": () => "I couldn’t verify the company",
  "Already contacted by a teammate": () => "a teammate already reached out",
  "Opted out": () => "they asked us not to get in touch",
  "Not interested": () => "they said no thanks",
  "Outreach stopped": () => "you stopped the outreach",
};
const exclusion = (c: Contact) =>
  exclusions[c.blocked!]?.(c) ?? c.blocked!.toLowerCase();
const ruledOut = (c: Contact) =>
  skipped(c)
    ? `You skipped ${first(c)}. Say “bring ${first(c)} back” to undo it.`
    : c.revision
      ? `I’ve stopped with ${first(c)}: ${exclusion(c)}.`
      : `I left ${first(c)} out: ${exclusion(c)}.`;
export const minutes = (c: Contact, { offset }: Queue) =>
  Math.max(0, Math.ceil((c.due! - offset - Date.now()) / 60000));
function when(c: Contact, queue: Queue) {
  const left = minutes(c, queue);
  return left < 1
    ? "any moment now"
    : left <= 90
      ? `in ${left} minute${left === 1 ? "" : "s"}`
      : `in about ${Math.round(left / 60)} hours`;
}

function progress(c: Contact, queue: Queue) {
  const name = first(c);
  if (c.blocked) return ruledOut(c);
  if (c.pending) return `I’m checking whether ${name}’s message arrived.`;
  if (c.won)
    return `${c.profile.company} became a customer, so you earned $100 in demo credit.`;
  if (c.booked)
    return `${name} booked a call with Sam, who takes it from here.`;
  if (c.drafting) return `I’m still writing ${name}’s draft.`;
  if (c.choices.length)
    return `${name} wrote back. I’ve drafted replies, and nothing goes out until you approve one.`;
  if (c.status === "Link sent")
    return `${name} has Sam’s calendar, and I’m waiting for a booking.`;
  if (c.revision)
    return c.history.at(-1)?.incoming
      ? `${name} wrote back, and no reply has gone out.`
      : `Your message to ${name} went out. No reply yet.`;
  if (queue.paused)
    return `New intros are paused, so ${name}’s waits until you resume.`;
  return c.due
    ? `${name}’s intro goes out ${when(c, queue)} unless you skip, edit or pause.`
    : `${name} is in the queue. You’ll see the draft here before the 15 minutes start.`;
}

function bond(c: Contact) {
  const { workedTogether, lastContactDays: days } = c.profile;
  const touch = days == null ? "" : `were last in touch ${days} days ago`;
  return workedTogether
    ? `You worked with ${first(c)}${touch && ` and ${touch}`}.`
    : `I don’t see that you and ${first(c)} worked together${touch && `, and you ${touch}`}.`;
}
function why(c: Contact) {
  if (c.blocked) return ruledOut(c);
  const { signal, facts } = c.profile;
  return [bond(c), signal, facts?.task && `I can help with ${facts.task}.`]
    .filter(Boolean)
    .join(" ");
}
function compare(a: Contact, b: Contact) {
  if (a.blocked || b.blocked)
    return [a, b].map((c) => (c.blocked ? ruledOut(c) : bond(c))).join(" ");
  const closer = [a, b].filter((c) => c.profile.workedTogether);
  return `${bond(a)} ${bond(b)}${closer.length === 1 ? ` That’s why ${first(closer[0])} comes first.` : ""}`;
}

// Without a model, only trim. Every sentence left is one the employee already saw.
function trim(text: string, c: Contact, queue: Queue): Suggestion {
  const draft = c.choices[0] ?? c.opener;
  const keep = [
    ...text.matchAll(
      /\b(?:mention|include|keep|add) (?:the |our |my |an? )?(\w{3,})/g,
    ),
  ].map(([, word]) => (/^(?:offer|pitch)$/.test(word) ? "viktor" : word));
  const has = (line: string, word: string) => normalize(line).includes(word);
  const kept = keep.every((word) => has(draft, word));
  // The line about Viktor is why they're writing, so it only goes when they ask. Blunt
  // writers say what it does in a second sentence.
  const pitched =
    keep.includes("viktor") ||
    !/\b(?:salesy|sales|pitch|viktor|product)\b/.test(text);
  if (
    kept &&
    /\b(?:short|shorter|shorten|trim|cut|brief|briefer|concise|tighter|salesy|pitch)\b/.test(
      text,
    )
  ) {
    const lines = draft.split(/(?<=[.!?])\s+/);
    const question = lines.findIndex((line) => line.endsWith("?"));
    const short = lines.filter(
      (line, i) =>
        i === 0 ||
        i === question ||
        line.includes(calendar) ||
        (pitched && /\bviktor\b|^it’s an ai employee\b/i.test(line)) ||
        keep.some((word) => has(line, word)),
    );
    return { intent: "rewrite", person: c.profile.name, text: short.join(" ") };
  }
  if (kept && keep.length)
    return say(`${first(c)}’s draft already covers that.`, c.profile.name);
  return say(
    `I can only trim drafts right now, not reword them. You can edit ${first(c)}’s yourself.${c.due && !queue.paused ? ` It still goes out ${when(c, queue)} as written.` : ""}`,
    c.profile.name,
  );
}

function explain(message: string, queue: Queue, focus: string): Suggestion {
  const { contacts, paused } = queue;
  const text = words(message);
  const mentioned = named(text, contacts);
  const current = contacts.find((r) => r.profile.name === focus);
  const c = mentioned[0] ?? current;
  const about = (reply: string) => say(reply, c?.profile.name);
  const asks = (pattern: RegExp) => pattern.test(text);
  const question = asks(
    /^(?:why|who|when|what|how|did|does|is|should|can i)\b/,
  );

  if (mentioned.length && asks(/\bpause\b/))
    return about(
      `I can’t pause one person. I can skip ${first(mentioned[0])} or pause all new intros. Which would you like?`,
    );
  if (
    c &&
    !question &&
    asks(
      /\b(?:short|shorter|shorten|trim|cut|brief|briefer|concise|tighter|salesy|pitch|reword|rewrite|rephrase|mention|include|add|remove|change|casual|formal|friendlier|warmer|tone|longer)\b|\btake .+ out\b/,
    )
  )
    return trim(text, c, queue);
  if (
    /\$\s?\d/.test(message) ||
    asks(/\b(?:bonus|credit|commission|paid|money|earn|reward|payout)\b/)
  )
    return say(
      "You earn $100 for each person you introduce who becomes a customer. A reply or a call doesn’t count on its own. In this demo it’s credit, not real money.",
    );
  if (asks(/\b(?:private|privacy|sales)\b|\bwho (?:can|will) see\b/))
    return say(
      "Sales can see a thread once its intro goes out. Mark someone private before a call is booked and that thread stays between us.",
    );
  if (
    (asks(/\bundo\b/) && contacts.some(skipped)) ||
    (asks(/\bskip/) && asks(/\b(?:undo|reverse|back)\b/))
  )
    return say(
      `You can undo any skip, but someone who opted out stays out.${contacts
        .filter(skipped)
        .slice(0, 1)
        .map((r) => ` Say “bring ${first(r)} back” to undo that one.`)
        .join("")}`,
    );
  if (asks(/\b(?:minutes?|veto|window|stop|undo|unsend|recall|cancel)\b/))
    return about(
      `Once I show you a draft, you have 15 minutes to skip, edit or pause. After that I send it, and I can’t take it back.${c?.due && !paused ? ` ${first(c)}’s goes out ${when(c, queue)}.` : ""}`,
    );
  const pair =
    mentioned.length === 1 && current && asks(/\b(?:over|instead of|before)\b/)
      ? [...new Set([current, ...mentioned])]
      : mentioned;
  if (pair.length > 1)
    return question || message.includes("?") || pair !== mentioned
      ? about(compare(pair[0], pair[1]))
      : say(
          `One person at a time, please. ${first(pair[0])} or ${first(pair[1])} first?`,
        );
  if (
    !mentioned.length &&
    asks(
      /\b(?:rule|ruled|left|leave|excluded?|skipped|reject(?:ed)?)\b|\bwho.*\bnot\b/,
    )
  ) {
    const out = contacts
      .filter((r) => r.blocked && !r.revision && !skipped(r))
      .map((r) => `${first(r)} (${exclusion(r)})`);
    if (out.length > 4) out.splice(3, out.length, `${out.length - 3} more`);
    const mine = contacts.filter(skipped).map(first);
    return say(
      (out.length ? `I left out ${list(out)}.` : "I haven’t left anyone out.") +
        (mine.length ? ` You skipped ${list(mine)}.` : ""),
    );
  }
  if (c && question && asks(/\bskip\b/) && !c.blocked && !c.revision)
    return about(
      `If you skip ${first(c)}, nothing goes out and I move on to the next person. You can undo it. ${bond(c)}`,
    );
  if (
    c &&
    asks(
      mentioned.length
        ? /\b(?:why|pick|picked|choose|chose|who|about)\b/
        : /\b(?:pick|picked|choose|chose)\b|\bwhy (?:her|him|them|this|first)\b|^why$/,
    )
  )
    return about(why(c));
  if (asks(/\b(?:approve|for me|on my behalf|as me)\b/))
    return say(
      "I send the first intro if you don’t stop it. After someone writes back, I only draft, and you approve every reply.",
    );
  if (asks(/\b(?:how many|how often|per day|a day|daily)\b/))
    return say(
      "At most one new intro a day, so it never looks like a blast from your account.",
    );
  if (asks(/\b(?:real|simulated|fake|demo)\b/))
    return say(
      "This is a demo. The people, LinkedIn and bookings are simulated, so nothing reaches a real person.",
    );
  if (!mentioned.length && asks(/\b(?:sam|calls?|meeting|booking|booked)\b/))
    return say(
      "Sam in Sales takes the call once someone books, so you don’t have to pitch or join.",
    );
  if (
    c &&
    asks(/^(?:please )?send\b.*\b(?:it|this|now)\b/) &&
    !c.choices.length
  )
    return about(
      `I always wait the full 15 minutes before an intro goes out. ${progress(c, queue)}`,
    );
  if (
    c &&
    asks(
      /^(?:please )?(?:send|show|open|read)\b.*\b(?:it|this|now|draft|intro|thread|message|reply)\b/,
    )
  )
    return { intent: "show", person: c.profile.name, text: "" };
  if (c && mentioned.length) return about(progress(c, queue));
  if (
    asks(
      /\b(?:status|next|pending|queue|reply|replied|respond(?:ed)?|answered|sent|heard|happening|going on|go out|goes out)\b|\bwhen\b.*\b(?:send|sending|it|this)\b/,
    )
  ) {
    const open = contacts.filter((r) => !r.blocked);
    const waiting = open.find((r) => !r.revision);
    return say(
      open
        // One line says a pause holds everyone who hasn't been contacted.
        .filter((r) => !paused || r.revision || r === waiting)
        .slice(0, 2)
        .map((r) => progress(r, queue))
        .join(" ") || "Nobody is in your queue right now.",
    );
  }
  if (
    asks(
      /^(?:thanks|thank you|thx|ty|cheers|great|nice|cool|perfect|ok|okay)\b/,
    )
  )
    return say("Anytime. I’ll bring you anything that needs a decision.");
  const offer = `I can tell you why I picked ${c && !c.blocked ? first(c) : "someone"}, change a draft, or skip or pause intros.`;
  return say(
    asks(
      /^(?:hi|hey|hello|yo|morning|good morning|help)\b|\bwhat (?:can|do) you\b|\bhow are you\b/,
    )
      ? `Hey. ${offer}`
      : `That’s outside what I can help with here. ${offer}`,
  );
}

// Plain chat text, however the model formatted it.
export const tidy = (text: string) =>
  text
    .replace(/^\s*(?:#{1,6}|[-*•]|\d+\.)\s+/gm, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s*—\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?][”")]?)\s+(?=[\p{Lu}“"$])/u)
    .slice(0, 3)
    .join(" ");

export const linked = (text: string, calendarAllowed: boolean) =>
  !validCalendar(text, calendarAllowed) ||
  /https?:|www\./i.test(text.replace(calendar, ""));

// Offer a control only when its command would work. Otherwise say why it won't.
export function settle(
  { intent, person, text }: Suggestion,
  queue: Queue,
  focus: string,
): Suggestion {
  const { contacts, paused } = queue;
  if (intent === "pause" && paused)
    return say("New intros are already paused. You can still answer replies.");
  if (intent === "resume" && !paused)
    return say("New intros are already running.");
  if (intent === "pause" || intent === "resume")
    return { intent, person: "", text: "" };
  // The DM moves on to the next person after a skip, so "undo" never means focus.
  if (intent === "unskip" && !person) {
    const back = contacts.filter(skipped);
    if (back.length !== 1)
      return say(
        back.length
          ? `Who should I bring back, ${list(back.map(first), "or")}?`
          : "You haven’t skipped anyone.",
      );
    person = back[0].profile.name;
  }
  const matches = named(words(person || focus), contacts);
  const c = matches.length === 1 ? matches[0] : undefined;
  if (intent === "answer") return say(tidy(text), person && c?.profile.name);
  if (!c) return say("Which person did you mean?");
  const name = first(c);
  const no = (reason: string) => say(reason, c.profile.name);
  const yes = { intent, person: c.profile.name, text: "" };
  if (intent === "private")
    return c.private
      ? no(`${name} is already private.`)
      : c.booked
        ? no(
            `${name} has a call booked with Sam, so I can’t hide the thread from him.`,
          )
        : yes;
  if (intent === "share")
    return c.private
      ? yes
      : no(`${name} isn’t private, so Sales sees the thread once it’s sent.`);
  if (intent === "unskip")
    return skipped(c)
      ? yes
      : no(
          c.blocked
            ? `I can only undo your own skips. ${ruledOut(c)}`
            : `You haven’t skipped ${name}. ${progress(c, queue)}`,
        );
  if (c.blocked) return no(ruledOut(c));
  if (intent === "show") return yes;
  if (c.pending)
    return no(
      `${name}’s message may already be out, so I can’t change it. I’m checking the receipt.`,
    );
  if (intent === "skip")
    return c.revision
      ? no(
          `${name}’s intro already went out, so I can’t take it back. Nothing else goes out without your approval.`,
        )
      : yes;
  if (c.drafting) return no(progress(c, queue));
  if (c.revision && !c.choices.length)
    return no(`There’s no draft for ${name} to change. ${progress(c, queue)}`);
  if (!c.revision && paused)
    return no(
      `New intros are paused, so I can’t save a new draft for ${name}. Resume intros, then ask me again.`,
    );
  if (!c.revision && !c.due && !c.awaitingPreview)
    return no(
      `${name} isn’t up yet. You can change the draft when I show it to you, before the 15 minutes start.`,
    );
  const draft = text.replace(/\s*—\s*/g, ", ").trim();
  if (linked(draft, !!c.ending))
    return no(
      `I keep links out of drafts. You can share Sam’s calendar once ${name} asks for a call.`,
    );
  if (normalize(draft) === normalize(c.choices[0] ?? c.opener))
    return no(
      `I can’t get ${name}’s draft any shorter or better. Tell me what to change, or edit it yourself.`,
    );
  return { ...yes, text: draft };
}

export const respond = (message: string, queue: Queue, focus: string) =>
  settle(
    command(message, queue, focus) ?? explain(message, queue, focus),
    queue,
    focus,
  );
