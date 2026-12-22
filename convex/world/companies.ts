import type { Connection } from "../provider";
import { companies } from "../targeting";

type Facts = NonNullable<Connection["facts"]>;
const company = (
  what: string,
  headcount: number,
  city: string,
  industry: string,
  more?: Pick<Facts, "task" | "example" | "sample" | "exclude">,
): Facts => ({
  overview: `${what} · ${headcount.toLocaleString("en-US")} employees · ${city}`,
  headcount,
  industry,
  ...more,
});
const customer = { exclude: "Existing customer" };
const competitor = { exclude: "Competitor" };

// Fictional. A company gets a task and example once we know Viktor fits, so a
// founder anywhere else stays on hold as unverified.
const directory = {
  Tallowquince: company("Brand agency", 26, "Bristol", "Advertising services", {
    task: "monthly brand reports",
    example: "draft one from the tracking numbers",
    sample:
      "“Recall rose from 18% to 22% after the bus ads. Social stayed flat. Keep the outdoor spend and test two new captions in March.”",
  }),
  Quillhassock: company("Content studio", 14, "Dublin", "Writing and editing", {
    task: "editorial briefs",
    example: "draft a brief from the kickoff notes",
    sample:
      "“Reader: a first-time landlord. Promise: know what to check before signing. Leave out tax, the client covers it elsewhere.”",
  }),
  Hobblegate: company("Property management", 40, "Manchester", "Real estate", {
    task: "landlord updates",
    example: "draft updates from the repair log",
    sample:
      "“Flat 4: boiler fixed on Tuesday for £180. Flat 7: damp check booked for the 12th. Nothing needs your approval this month.”",
  }),
  Buntingmoor: company("Event production", 22, "Barcelona", "Events services", {
    task: "event recaps",
    example: "draft a recap from the run sheet",
    sample:
      "“210 of 260 guests checked in. Doors opened 12 minutes late because of the badge printer. Bring a spare in June.”",
  }),
  Ottersby: company("Bookkeeping firm", 16, "Toronto", "Accounting", {
    task: "month-end summaries",
    example: "draft one from the ledger export",
    sample:
      "“Revenue was up $4,200 on October. Software costs doubled after the annual renewal. Three receipts are still missing.”",
  }),
  "Plumbline & Daughters": company(
    "Architecture practice",
    19,
    "Copenhagen",
    "Architecture and planning",
    {
      task: "site visit reports",
      example: "turn site notes into a report",
      sample:
        "“Second floor framing is done. The stair opening is 40 mm too narrow. Contractor to confirm a fix before Thursday.”",
    },
  ),
  Gablewright: company("Grant consultancy", 9, "Dublin", "Fundraising", {
    task: "grant applications",
    example: "draft a first section from the project notes",
    sample:
      "“The kitchen serves 90 meals a week. This grant would add a second evening and pay one part-time cook for a year.”",
  }),
  "Quernlark Roasters": company(
    "Wholesale coffee",
    28,
    "Denver",
    "Food and beverage services",
    {
      task: "wholesale quotes",
      example: "draft a quote from your price list",
      sample:
        "“12 kg of the house blend a week at $17.50 per kg. Free delivery on Mondays. Price holds until the end of March.”",
    },
  ),
  "Larkbridge Supply": company(
    "Dental supplies",
    35,
    "Chicago",
    "Medical equipment",
    {
      task: "account reviews",
      example: "draft a review from the order history",
      sample:
        "“Glove orders fell from six boxes to two in October. Everything else held steady. Ask whether they switched supplier.”",
    },
  ),
  "Sundial Staffing": company(
    "Temp staffing",
    21,
    "Austin",
    "Staffing and recruiting",
    {
      task: "candidate summaries",
      example: "draft summaries from screening calls",
      sample:
        "“Available from the 4th, weekdays only. Two years on a hotel front desk. Check the forklift licence before placing.”",
    },
  ),
  "Peppermoth PR": company("PR agency", 17, "London", "Public relations", {
    task: "coverage reports",
    example: "draft a report from the clippings",
    sample:
      "“Nine pieces, two national. The founder interview drove most of the visits. The product launch got one line.”",
  }),
  "Redthread Translation": company(
    "Translation bureau",
    30,
    "Warsaw",
    "Translation and localization",
    {
      task: "project quotes",
      example: "draft a quote from the source file and your rates",
      sample:
        "“8,400 words, 1,100 repeated. Two translators and one reviewer. Ready in six working days.”",
    },
  ),
  Stillbarre: company(
    "Boutique fitness studios",
    24,
    "Amsterdam",
    "Wellness and fitness",
    {
      task: "member newsletters",
      example: "draft an issue from the class schedule",
      sample:
        "“Two new early classes on Wednesdays. The reformer room is closed until the 9th. Bring a friend free this weekend.”",
    },
  ),
  Kindlefallow: company("Solar installer", 38, "Lisbon", "Renewable energy", {
    task: "site proposals",
    example: "draft a proposal from the survey notes",
    sample:
      "“South roof fits 14 panels. The chimney shades two of them after 3 pm. Quote both layouts and explain the difference.”",
  }),
  "Foxglove Ops": company(
    "Legal operations firm",
    13,
    "New York",
    "Legal services",
    {
      task: "contract summaries",
      example: "draft a summary from the contract text",
      sample:
        "“Renews automatically on 1 May. Notice period is 60 days. Clause 9 caps liability at one year of fees.”",
    },
  ),
  Rattanbourne: company("Furniture importer", 20, "Amsterdam", "Wholesale", {
    task: "supplier comparisons",
    example: "compare supplier quotes side by side",
    sample:
      "“Supplier B is €6 cheaper per chair but needs an order of 200. Supplier A ships 50 and arrives two weeks sooner.”",
  }),
  Nettlebrook: company(
    "Team training",
    15,
    "Manchester",
    "Professional training",
    {
      task: "workshop recaps",
      example: "draft a recap from the facilitator notes",
      sample:
        "“The group agreed on one rule: no feedback by email. Two managers want a follow-up on difficult conversations.”",
    },
  ),
  "Tidepool Trips": company(
    "Corporate travel",
    27,
    "Singapore",
    "Travel arrangements",
    {
      task: "trip proposals",
      example: "draft an itinerary from the client brief",
      sample:
        "“Two nights near the venue, then the coast. The direct flight costs $90 more and saves five hours.”",
    },
  ),
  "Goldfinch Audio": company(
    "Podcast production",
    11,
    "Berlin",
    "Media production",
    {
      task: "show notes",
      example: "draft show notes from the transcript",
      sample:
        "“04:10 Why the first bakery closed. 11:35 Hiring a sister. 22:50 The question she wishes customers asked.”",
    },
  ),
  "Ironbark Fleet": company(
    "Van fleet servicing",
    44,
    "Melbourne",
    "Vehicle maintenance",
    {
      task: "service reports",
      example: "draft a report from the mechanic’s notes",
      sample:
        "“Van 12: front pads at 3 mm, replace within 2,000 km. Van 15: passed. Van 19: waiting on a wiper motor.”",
    },
  ),
  "Marlow & Pike": company(
    "Market research",
    23,
    "Chicago",
    "Market research",
    {
      task: "survey readouts",
      example: "draft a readout from the survey export",
      sample:
        "“Six in ten prefer the smaller pack. Price came up less than storage. Ask the 40 who said neither.”",
    },
  ),
  Blueharrow: company(
    "SEO consultancy",
    12,
    "Barcelona",
    "Advertising services",
    {
      task: "ranking reports",
      example: "draft a report from the keyword export",
      sample:
        "“Three pages moved onto page one. The pricing page dropped four places after the redesign. Fix the missing heading first.”",
    },
  ),
  Pantrygrid: company("Restaurant supply", 33, "Toronto", "Wholesale", {
    task: "reorder lists",
    example: "draft a reorder list from last week’s sales",
    sample:
      "“Order 30 kg of flour, up from 24. Skip lemons, there are two cases left. Olive oil arrives Friday.”",
  }),
  Sorrelhouse: company(
    "Interior design studio",
    10,
    "Paris",
    "Interior design",
    {
      task: "client proposals",
      example: "draft a proposal from the consultation notes",
      sample:
        "“Keep the oak table. Replace the overhead light with two wall lamps. Phase one covers the living room only.”",
    },
  ),

  Murmurdesk: company("Helpdesk software", 60, "Dublin", "Software", customer),
  Hearthbracken: company(
    "Insurance broker",
    45,
    "Manchester",
    "Insurance",
    customer,
  ),
  Bramblecrate: company(
    "Gift subscriptions",
    18,
    "Bristol",
    "Retail",
    customer,
  ),
  Mossgrass: company(
    "Garden design network",
    25,
    "Seattle",
    "Design services",
    customer,
  ),
  Stampfallow: company(
    "Direct mail",
    34,
    "Warsaw",
    "Printing services",
    customer,
  ),
  Aidekick: company(
    "AI assistant for teams",
    50,
    "Seattle",
    "Software",
    competitor,
  ),
  "Inklehand AI": company(
    "AI office automation",
    28,
    "Stockholm",
    "Software",
    competitor,
  ),
  Errandwick: company(
    "AI coworker software",
    70,
    "London",
    "Software",
    competitor,
  ),

  "Self-employed": { overview: "Independent" },
  "Stealth startup": {},
  "Otterlatch Games": company("Indie game studio", 7, "Edinburgh", "Games"),
  "Kiln & Crumb": company(
    "Bakery",
    16,
    "Copenhagen",
    "Food and beverage services",
  ),
  "Quarry Lane Ventures": company("Seed fund", 12, "London", "Venture capital"),
  "Orchard Robotics Club": company(
    "Volunteer youth club",
    6,
    "Toronto",
    "Education",
  ),
  "Marram Foundation": company("Charity", 35, "Nairobi", "Non-profit"),
  "Dunlinrow Capital": company(
    "Growth investor",
    40,
    "New York",
    "Venture capital",
  ),
  Brightside: company(
    "Paid media agency",
    55,
    "London",
    "Advertising services",
  ),
  "Pine Press": company(
    "Independent publisher",
    40,
    "Austin",
    "Book publishing",
  ),
  "Kern Studio": company("Design studio", 60, "Berlin", "Design services"),
  "Harbour Talent": company(
    "Recruiting firm",
    90,
    "Toronto",
    "Staffing and recruiting",
  ),
  "Mosswick Learning": company(
    "Language learning app",
    120,
    "Berlin",
    "Education",
  ),
  Yokehaul: company("Freight booking", 300, "Chicago", "Transportation"),
  Billquince: company("Invoicing software", 85, "Amsterdam", "Software"),
  "Oakmere Mutual": company("Insurer", 1400, "Dublin", "Insurance"),
  "Fennel & Thistle": company(
    "Packaged foods",
    210,
    "Lisbon",
    "Food production",
  ),
  "Glasswren Analytics": company("Product analytics", 75, "London", "Software"),
  Lampthicket: company("Online home goods", 160, "Stockholm", "Retail"),
  "Cobaltine Health": company("Clinic software", 230, "Manchester", "Software"),
  "Saltmarsh Getaways": company(
    "Holiday rentals",
    140,
    "Barcelona",
    "Travel arrangements",
  ),
  "Ferrous Fox": company("Developer tools", 65, "Toronto", "Software"),
  "Kitewire Mobile": company(
    "Mobile network",
    900,
    "Warsaw",
    "Telecommunications",
  ),
  "Blue Egret Consulting": company(
    "Management consulting",
    350,
    "New York",
    "Business consulting",
  ),
  "Marigold Basket": company("Grocery delivery", 480, "Amsterdam", "Retail"),
  "Stackpole & Reed": company(
    "Enterprise software",
    1100,
    "Chicago",
    "Software",
  ),
  "Nightjar Arcade": company("Game studio", 110, "Edinburgh", "Games"),
  "Tidewell Power": company(
    "Wind and grid operator",
    520,
    "Copenhagen",
    "Renewable energy",
  ),
  "Wren & Fable": company(
    "Communications agency",
    48,
    "London",
    "Public relations",
  ),
  Copperthrift: company("Banking app", 270, "London", "Financial services"),
  Haldenbot: company("Warehouse robotics", 190, "Berlin", "Robotics"),
  Curlewpay: company("Payments", 400, "Singapore", "Financial services"),
  "Pebblecast Cloud": company("Cloud hosting", 600, "Seattle", "Software"),
  "Thornbury Rail": company("Rail operator", 3000, "London", "Transportation"),
  Scootmoor: company("Electric scooters", 150, "Berlin", "Transportation"),
  "Hollis & Vane": company("Law firm", 220, "Chicago", "Legal services"),
  "Mapledown Council": company(
    "Local government",
    2600,
    "Manchester",
    "Government",
  ),
  "Bellwether Museum": company("Museum", 80, "Paris", "Museums"),
  "Penhallow Hospital": company("Hospital", 1900, "Bristol", "Hospitals"),
  "Elm Street Primary": company(
    "Primary school",
    38,
    "Manchester",
    "Education",
  ),
  "Dunmarrow University": company("University", 2100, "Dublin", "Education"),
  "Kestrel Valley University": company(
    "University",
    3400,
    "Toronto",
    "Education",
  ),
  "Lindenau Academy": company("University", 900, "Berlin", "Education"),
  "Mirov Institute of Technology": company(
    "University",
    1700,
    "Warsaw",
    "Education",
  ),
  "Northfield Polytechnic": company(
    "University",
    1500,
    "Manchester",
    "Education",
  ),
  "Ridgeline State University": company(
    "University",
    2800,
    "Denver",
    "Education",
  ),
  "Solverde University": company("University", 1200, "Lisbon", "Education"),
  "Vasterby University": company("University", 2300, "Stockholm", "Education"),
};

export type Company =
  | keyof typeof directory
  // Already described in targeting.ts.
  | "Northline"
  | "Fieldwork"
  | "Waypoint"
  | "Sparrow"
  | "Metric"
  | "Twin";
export const facts: Record<string, Facts> = { ...companies, ...directory };
