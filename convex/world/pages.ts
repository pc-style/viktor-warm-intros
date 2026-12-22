import type { Connection } from "../provider";
import { employees, team } from "../team";
import { network, pick } from "./network.ts";

// What a LinkedIn page shows beyond `details`. Worked out from the profile, so anyone
// added to people.ts gets a full page. Only the browser reads it.

// The words behind a prospect's signal, copied from their post or the one in `hiring`.
export const quotes: Record<string, string> = {
  "harriet-boone": "We had written two pages without saying.",
  "calvin-meeks": "someone finally put timestamps in the show notes",
  "annelise-vogt": "three reports written on the train home",
  "caspian-reuter": "We surveyed 900 people about packaging.",
  "mirela-popa": "Eight shows, two producers, one shared calendar.",
  "darnell-price":
    "Each one started as a ten-minute call and a page of my terrible handwriting.",
  "colette-marchand": "our shortlist had three names instead of ten",
  "fergus-tait": "If it’s two pages, nobody opens it again. We counted.",
  "wendell-hayes": "turn our mechanics’ notes into reports customers can read",
  "nadine-cole": "I answered four from the van",
  "garrett-voight": "The one I nearly skipped had quietly halved its orders.",
  "maren-visser":
    "Compared nine chair suppliers this week in a spreadsheet with 43 columns.",
  "desmond-clay": "write our month-end summaries in plain English",
  "paloma-reyes": "our proposal arrived a day after the other one",
  "fiona-garrity": "write the monthly updates our landlords get",
  "conor-maguire":
    "Submitted four grant applications before Friday’s deadline.",
  "adaeze-obi": "summarise contracts",
  "delphine-roux": "our proposal said what we would leave alone",
  "tiago-monteiro": "nobody updated Thursday’s reorder list",
  "cassidy-lane": "Our monthly brand report went from 30 slides to six.",
  "rowan-achebe":
    "It took six minutes to find the reason and two hours to write it up",
  "meredith-kwan":
    "If the chart needs a paragraph to explain it, the paragraph was the finding.",
  "astrid-nyberg": "So now the class changes come first.",
  "julian-marsh":
    "A hotel wanted 80 chairs, three options and an answer by lunch.",
  "nomvula-dlamini": "write up each event the morning after",
  "dorothea-finch": "It was in the order history all along.",
  "lorcan-mackie": "We opened studio number six.",
  "raquel-soler": "260 guests, one broken badge printer",
  "dominic-ashe": "somewhere warm, not too warm",
  "zuzana-horak": "Quoted 14 translation projects on Monday.",
  "agnieszka-lis":
    "We translated a wedding speech, a patent and a menu this week.",
  "bruno-teixeira": "We drew both layouts and let him choose.",
  "halima-yusuf": "with fewer logos and more so-what",
  "elliot-vance": "nobody had written down one date",
  "constance-webb": "Our reports now start with Monday.",
  "monroe-easton": "write up our candidate calls",
  "femke-smit": "a voice note, recorded in a walk-in fridge",
  "idris-bello": "every quote from last month is wrong",
  "ottilie-maas": "“Will you tell me when something breaks?” Yes. In writing.",
  "bernadette-shaw": "It took us a day to notice.",
  "curtis-bowen": "it took three days to write",
  "isla-drummond": "Useful sentences: four.",
  "malcolm-brodie": "It was in the site notes. It wasn’t in the report.",
  "henrik-vinter": "The building won, so we rewrote the proposal.",
  "grainne-doherty": "“good energy, Keith cried, follow up.”",
  "beatrix-lomax":
    "the client only wanted to talk about the photo in the tenth",
  "jerome-whitaker": "Ours is one page now",
  "seraphina-cross":
    "The report explaining it was three pages. The fix was one line.",
  "gunnar-ebert": "Tell me which van not to send to Geelong.",
  "xenia-falk": "The client booked a second study because of it.",
};
export const hiring: Record<string, string> = {
  "wendell-hayes":
    "We’re hiring in Melbourne: someone to turn our mechanics’ notes into reports customers can read. You don’t need to know vans. You will by March.",
  "desmond-clay":
    "Ottersby is hiring. We need someone to write our month-end summaries in plain English. If you’ve ever explained VAT to a relative, apply.",
  "fiona-garrity":
    "We’re looking for a coordinator in Manchester to write the monthly updates our landlords get. Short sentences and a thick skin, please.",
  "adaeze-obi":
    "Hiring an analyst to read and summarise contracts with us in New York. The interview is one contract, one page and a coffee.",
  "nomvula-dlamini":
    "Producer wanted in Barcelona. You’ll run the night, then write up each event the morning after. We provide the cold pizza.",
  "monroe-easton":
    "We’re hiring a coordinator in Austin to write up our candidate calls. The calls are fun. The backlog is less fun.",
};

// The first match wins. Everyone also gets their degree.
const skills: [role: RegExp, names: string[]][] = [
  [/student|intern\b/, ["Research", "Presentations"]],
  [/assistant|office of/, ["Scheduling", "Organisation"]],
  [/recruit|talent|\bhr\b|people/, ["Interviewing", "Hiring", "Onboarding"]],
  [/sales|account e|account m|revenue/, ["Negotiation", "Forecasting"]],
  [
    /founder|\bceo|^owner|director|president|partner/,
    ["Leadership", "Client relationships", "Business development"],
  ],
  [
    /market|brand|media|social|communicat|press|\bpr\b|publicity|influencer/,
    ["Campaign planning", "Copywriting", "Audience research"],
  ],
  [/design|animat|artist|photograph/, ["Visual design", "Prototyping"]],
  [
    /engineer|developer|\bcto|\bcio|architect|maintainer|technic/,
    ["Troubleshooting", "Technical documentation", "Project planning"],
  ],
  [/\bproduct\b|e-commerce/, ["Roadmapping", "Customer interviews"]],
  [
    /research|analy|scientist|actuary|economist/,
    ["Data analysis", "Report writing"],
  ],
  [
    /cfo|account|audit|tax|underwrit|credit|claims|compliance|law|trader|invest/,
    ["Risk assessment", "Reporting"],
  ],
  [/support|customer|community|contact/, ["Customer service", "Writing"]],
  [/writ|edit|journal|novel|agent\b/, ["Editing", "Storytelling"]],
  [
    /operat|\bcoo|suppl|fleet|warehouse|store|site|plan|procure|merch/,
    ["Operations", "Scheduling", "Supplier management"],
  ],
  [/teach|lectur|coach|facilitat|mentor/, ["Teaching", "Public speaking"]],
];
const ago = (days: number) =>
  days < 7
    ? `${days}d`
    : days < 30
      ? `${Math.floor(days / 7)}w`
      : `${Math.floor(days / 30)}mo`;

let coworkers: Map<string, string[]> | undefined;
function knownBy(id: string) {
  if (!coworkers) {
    coworkers = new Map();
    for (const employee of employees)
      for (const p of network(employee))
        coworkers.set(p.id, [...(coworkers.get(p.id) ?? []), team[employee]]);
  }
  return coworkers.get(id) ?? [];
}

export function page(p: Connection) {
  if (!p.details) return;
  const { id, details } = p;
  const role = p.role.toLowerCase();
  // Everyone who started this year did so recently, and their posts say so.
  const month =
    details.year >= 2026
      ? p.signalKind === "job"
        ? 11
        : 10
      : pick(id + "month", 1, 13);
  const from = details.year - pick(id + "before", 2, 6);
  const graduated = /student|intern\b/.test(role)
    ? details.year + 3
    : from - pick(id + "school", 0, 9);
  // A hiring post sits below the latest one, so the latest has to be newer.
  const days = p.signalDays;
  const posted =
    days && p.signalKind === "post"
      ? days
      : pick(id, 1, days && hiring[id] ? days : 60);
  const reach = Number(details.followers.replace(",", "")) || 200;
  const likes = pick(id + "likes", 6, 20 + Math.ceil(reach / 20));
  const names = new Set([
    ...(skills.find(([match]) => match.test(role))?.[1] ?? [
      "Project management",
    ]),
    details.degree,
  ]);
  return {
    verified: pick(id + "verified", 0, 3) === 0,
    quote: quotes[id],
    mutual: knownBy(id),
    latest: {
      age: ago(posted),
      likes,
      comments: Math.floor(likes / pick(id + "comments", 4, 12)),
      reposts: Math.floor(likes / pick(id + "reposts", 14, 40)),
    },
    older: hiring[id]
      ? [
          {
            text: hiring[id],
            age: ago(p.signalDays ?? 14),
            likes: Math.ceil(likes / 2),
            comments: 3,
            reposts: 4,
          },
        ]
      : [],
    month: String(month).padStart(2, "0"),
    before: { from: `${from}-${String(pick(id, 1, 13)).padStart(2, "0")}` },
    studied: [graduated - 3, graduated] as [number, number],
    skills: [...names].map((name): [string, number] => [
      name,
      pick(id + name, 2, 40),
    ]),
    viewed: [] as [string, string][],
  };
}
