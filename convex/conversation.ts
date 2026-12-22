import { voice } from "./voice";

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
  /\b(?:schedule|set up|book|grab|arrange|have|do|want|love|see|join|request|hop on|get|find|jump on|organize) (?:a |an |the |some |quick |short |intro |video |product |another |live |\d+[- ]minute )*(?:call|demo|meeting|chat|walkthrough|time|slot)\b|\b(?:let's (?:talk|chat|meet|book)|when (?:are you|is sam) (?:free|available)|what times? (?:work|are|can)|happy to (?:chat|meet)|walk (?:me|us) through|your availability|got time to|can we (?:talk|meet|chat))\b/;
const link =
  /\b(?:re[ -]?)?(?:send|share|drop|give|forward|have|get) (?:me |us )?(?:the |a |your |sam's )?(?:booking |calendar |cal |scheduling )?(?:link|calendar|invite|availability)\b/;
const resource =
  /\b(?:case stud(?:y|ies)|article|blog|docs?|documentation|(?:web)?site|recording|report|sample|example|video|deck|brochure|pricing page|whitepaper|guide|product page)\b/;
const signal =
  /\b(?:(?:i am |i'm |we're |we are |sounds? |very )?interested|happy to (?:take a look|see|try)|show (?:me|us)|(?:would|'d) love to (?:see|try|chat)|let's try|sounds (?:great|good)|count me in|i'm in|i'd like to try)\b/;
const hesitation =
  /\b(?:why switch|not convinced|already (?:use|do|have)|not sure|skeptical|maybe later|not ready|hold off|not now|just curious|only if|not yet|not looking|not a good time)\b/;
const privacy =
  /\b(?:privacy|confidential|security|gdpr|pii|names?|data|access|stor(?:e|ed|age)|retention|anonymi[sz]ed|permissions?)\b/;
const pricing =
  /\b(?:costs?|price|prices|pricing|charges?|subscription|how much|discount|budget|trial|fees?|free plan|paid plan|is (?:this|it) free)\b/;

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

// An explicit stop always wins. Only carry context across consecutive incoming messages.
export function decision(raw: string, sent = false, previous = "") {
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
  const sample = /\b(?:example|sample|mock.up|illustration|preview)\b/.test(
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
            : sample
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

// Every line answers first. A question back may only follow the answer.
export function replies(
  text: string,
  sent: boolean,
  employee: string,
  previous = "",
  example?: string,
  aboutBonus = false,
) {
  const { resending, price, secure, closed, ...intent } = decision(
    text,
    sent,
    previous,
  );
  if (closed) return [];
  const topic = aboutBonus ? "bonus" : intent.topic;
  const offer = topic === "bonus" ? intent.call : intent.offer;
  const style = voice(employee);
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
        "I don’t have a confirmed price. I can check with Sam.",
        "I’d rather get you an accurate quote. How big is the team?",
        "Let me check what it would cost for your setup.",
      ];
      break;
    case "privacy":
      lines = [
        "I’d rather check with our team than guess.",
        "Let me check, and meanwhile we can use a made-up example with no real details.",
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
          : employee === "Nina"
            ? [
                "yep!",
                "of course, happy to set that up.",
                "sure, pick whatever time works.",
              ]
            : employee === "Alex"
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
        style.check,
        "I think so, but let’s test it on a blank copy first.",
        "I’d rather try it with a blank copy than promise.",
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
      employee === "Nina" ? line[0].toLowerCase() + line.slice(1) : line;
    return (
      body +
      ((secure || topic === "bonus") && price
        ? " I’ll check pricing too."
        : "") +
      (offer ? handoff(employee) : "")
    );
  });
}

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
