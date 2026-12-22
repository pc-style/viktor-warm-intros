export const details = {
  maya: {
    city: "london",
    headline: "Paid search & social for independent brands",
    color: "#123c46",
    school: "University of Leeds",
    degree: "Marketing",
    previous: "Brightside",
    title: "Paid Media Lead",
    year: 2022,
    followers: "3,428",
    post: "We cut our Friday client report from nine slides to one page. The bit that stayed? A short answer to “what would you do differently next week?”",
  },
  jo: {
    city: "austin",
    headline: "Newsletter partnerships & sponsorships",
    color: "#a23823",
    school: "University of Texas at Austin",
    degree: "Communication",
    previous: "Pine Press",
    title: "Partnerships Manager",
    year: 2023,
    followers: "2,071",
    post: "A brand asked us for three previous campaigns in the same niche. Finding the results took five minutes. Finding the original briefs took the whole afternoon.",
  },
  rosa: {
    city: "berlin",
    headline: "Research operations for product teams",
    color: "#6a4277",
    school: "Freie Universität Berlin",
    degree: "Psychology",
    previous: "Kern Studio",
    title: "Research Director",
    year: 2021,
    followers: "1,745",
    post: "We tried adding one quote that contradicted each finding in our latest research brief. That page got more comments from the product team than the rest of the report combined.",
  },
  ben: {
    city: "toronto",
    headline: "Building engineering teams across Canada",
    color: "#29468b",
    school: "University of Toronto",
    degree: "Economics",
    previous: "Harbour Talent",
    title: "Technical Recruiter",
    year: 2020,
    followers: "5,168",
    post: "My favourite question for a hiring manager on Monday: which of these interviews changed your mind? It tells me more than the scorecard.",
  },
  oliver: {
    city: "toronto",
    headline: "Weekly numbers for retail teams",
    color: "#0f6b5c",
    school: "McGill University",
    degree: "Mathematics",
    previous: "Corner Row",
    title: "Operations Manager",
    year: 2019,
    followers: "2,316",
    post: "We kept our own report template when we changed tools this month. Copying a blank version over took ten minutes, and nobody had to relearn where the numbers live.",
  },
  priya: {
    city: "berlin",
    headline: "Booking software for independent clinics",
    color: "#d9572b",
    school: "University of Warwick",
    degree: "Computer Science",
    previous: "Kindred Rota",
    title: "Product Lead",
    year: 2021,
    followers: "1,982",
    post: "A physiotherapist told me she keeps a paper diary next to our calendar because paper never asks her to log in again. We shipped longer sessions the same week.",
  },
  dana: {
    city: "",
    headline: "Working on something new",
    color: "#56687a",
    school: "Portland State University",
    degree: "Business Administration",
    previous: "Fern & Field",
    title: "Buyer",
    year: 2025,
    followers: "214",
    post: "Taking a few months to work out what’s next. If you run a small shop and hate your stock spreadsheet, can I ask you some questions?",
  },
  eli: {
    city: "austin",
    headline: "Scheduling for field service crews",
    color: "#1f7a45",
    school: "Texas State University",
    degree: "Management",
    previous: "Ridgeway Tools",
    title: "Operations Manager",
    year: 2020,
    followers: "1,127",
    post: "Our crews asked for fewer notifications, so we sent one text at 6 am with the whole day in it. Late arrivals dropped by a third.",
  },
  ana: {
    city: "",
    headline: "Interaction design student",
    color: "#56687a",
    school: "Orbit School of Design",
    degree: "Interaction Design",
    previous: "Paper Fox",
    title: "Shop Assistant",
    year: 2024,
    followers: "163",
    post: "Finished my first usability test today. Four out of five people missed the button I spent two days drawing.",
  },
  alex: {
    city: "london",
    headline: "AI assistants for back-office teams",
    color: "#3b3fd8",
    school: "University of Bristol",
    degree: "Engineering",
    previous: "Marlow Robotics",
    title: "Head of Product",
    year: 2023,
    followers: "6,420",
    post: "We turned down a customer this week because they wanted the assistant to send emails nobody had read. A person should press the button.",
  },
};

type Stats = { age: string; likes: number; comments: number; reposts: number };
type Page = {
  photo?: boolean;
  verified?: boolean;
  pronouns?: string;
  /** The words behind `signal`, copied from one of the two newest posts. */
  quote?: string;
  open?: string[];
  mutual: string[];
  latest: Stats;
  older?: (Stats & { text: string })[];
  /** Month the current role started. The year is in `details`. */
  month: string;
  now?: string;
  before: { from: string; text?: string };
  earlier?: { title: string; company: string; from: string; to: string }[];
  studied: [number, number];
  skills: [name: string, endorsements: number][];
  viewed: [name: string, headline: string][];
};
/** What the LinkedIn page shows beyond `details`. Never stored or sent to a model. */
export const pages: Record<string, Page | undefined> = {
  maya: {
    photo: true,
    verified: true,
    pronouns: "She/Her",
    quote: "We cut our Friday client report from nine slides to one page.",
    open: ["Speaking about client reporting", "Freelance paid social buyers"],
    mutual: ["Nina Patel", "Leo Martin", "Tessa Boyle", "Omar Haddad"],
    latest: { age: "2d", likes: 84, comments: 17, reposts: 3 },
    older: [
      {
        text: "Hiring our nineteenth person: a paid social buyer who likes writing as much as spreadsheets. London, three days in the office. Message me and tell me about a test that flopped.",
        age: "1w",
        likes: 61,
        comments: 22,
        reposts: 9,
      },
      {
        text: "A client asked why we paused their best-performing ad. It only looked good because we’d been showing it to people who had already bought. Turning it off cost them nothing.",
        age: "3w",
        likes: 212,
        comments: 38,
        reposts: 14,
      },
    ],
    month: "03",
    now: "Paid search and social for independent brands, mostly retail and food. Every client gets a one-page update on Friday, written by the person who ran the account.",
    before: {
      from: "2018-01",
      text: "Ran paid media for eleven retail accounts. The team grew from one to four.",
    },
    earlier: [
      {
        title: "Paid Social Executive",
        company: "Tandem Row",
        from: "2014-09",
        to: "2017-12",
      },
    ],
    studied: [2011, 2014],
    skills: [
      ["Paid social", 41],
      ["Client reporting", 28],
      ["Paid search", 33],
      ["Media planning", 19],
      ["Creative testing", 16],
      ["Budget forecasting", 9],
    ],
    viewed: [
      ["Tessa Boyle", "Paid social lead at Copperfield Row"],
      ["Omar Haddad", "Founder at Low Tide Media"],
      ["Grace Lin", "Head of growth at Marrow & Vine"],
      ["Callum Reid", "Performance marketing consultant"],
    ],
  },
  jo: {
    photo: true,
    pronouns: "She/Her",
    quote: "Finding the original briefs took the whole afternoon.",
    open: ["Newsletter sponsorships", "Podcast swaps"],
    mutual: ["Nina Patel", "Caleb Ortiz", "Mei Tan", "Harriet Vance"],
    latest: { age: "2d", likes: 57, comments: 23, reposts: 2 },
    older: [
      {
        text: "New rate card is out. We dropped the “premium placement” tier because nobody could explain what made it premium, including us.",
        age: "2w",
        likes: 96,
        comments: 14,
        reposts: 5,
      },
      {
        text: "Tuesday issue, 8,000 readers, one sponsor. Our best campaign this year had the plainest ad we’ve ever run: a photo, two sentences and a price.",
        age: "1mo",
        likes: 143,
        comments: 19,
        reposts: 11,
      },
    ],
    month: "06",
    now: "Sponsorship sales for six newsletters: proposals, rate cards and the follow-up after each campaign.",
    before: {
      from: "2019-02",
      text: "Booked sponsors for two food newsletters and a cookbook podcast.",
    },
    earlier: [
      {
        title: "Account Coordinator",
        company: "Lantern Weekly",
        from: "2015-07",
        to: "2019-01",
      },
    ],
    studied: [2011, 2015],
    skills: [
      ["Sponsorship sales", 36],
      ["Partnerships", 29],
      ["Proposal writing", 22],
      ["Newsletter strategy", 17],
      ["Negotiation", 14],
    ],
    viewed: [
      ["Caleb Ortiz", "Sponsorship manager at Daily Crumb"],
      ["Mei Tan", "Audience lead at Foldout"],
      ["Harriet Vance", "Partnerships at Slow Post"],
      ["Theo Marsh", "Newsletter editor and publisher"],
    ],
  },
  rosa: {
    photo: true,
    verified: true,
    pronouns: "She/Her",
    quote:
      "adding one quote that contradicted each finding in our latest research brief",
    open: ["Research panel partners in Germany", "Guest lectures"],
    mutual: ["Leo Martin", "Jonas Brandt", "Ines Keller", "Paul Adeyemi"],
    latest: { age: "2d", likes: 128, comments: 31, reposts: 12 },
    older: [
      {
        text: "Five interviews is enough to find a problem and far too few to size one. We now print that on the first page of every brief.",
        age: "3w",
        likes: 204,
        comments: 27,
        reposts: 33,
      },
      {
        text: "We pay participants the same day. It costs us one person’s Friday morning, and no-shows went from 1 in 4 to 1 in 11.",
        age: "1mo",
        likes: 176,
        comments: 20,
        reposts: 18,
      },
    ],
    month: "09",
    now: "Operations for a 32-person studio: recruiting, scheduling, consent, and the briefs our clients read.",
    before: {
      from: "2017-04",
      text: "Led customer research for consumer apps and two public transport projects.",
    },
    earlier: [
      {
        title: "UX Researcher",
        company: "Halden Labs",
        from: "2013-01",
        to: "2017-03",
      },
    ],
    studied: [2007, 2012],
    skills: [
      ["Research operations", 44],
      ["Interviewing", 38],
      ["Qualitative analysis", 31],
      ["Participant recruitment", 18],
      ["Workshop facilitation", 12],
    ],
    viewed: [
      ["Jonas Brandt", "Design researcher at Plinth & Pine"],
      ["Ines Keller", "Head of insights at Morgenlicht"],
      ["Paul Adeyemi", "Research operations at Tallwood"],
      ["Lena Vogt", "Service designer in Berlin"],
    ],
  },
  ben: {
    photo: true,
    pronouns: "He/Him",
    quote:
      "We’re hiring. Every Monday we turn interview notes into client shortlists",
    open: ["Hiring managers in Toronto and Montreal", "Contract recruiters"],
    mutual: ["Alex Rivera", "Simone Roy", "Dev Malhotra", "Marcus Field"],
    latest: { age: "2d", likes: 93, comments: 41, reposts: 6 },
    older: [
      {
        text: "We’re hiring. Every Monday we turn interview notes into client shortlists, and it has outgrown the two of us who do it. Toronto, three days a week in the office.",
        age: "1w",
        likes: 118,
        comments: 26,
        reposts: 19,
      },
      {
        text: "If you reject someone after a final interview, call them. It takes six minutes and they’ll remember it for ten years.",
        age: "1mo",
        likes: 341,
        comments: 58,
        reposts: 47,
      },
    ],
    month: "02",
    now: "Technical recruiting for software teams of 10 to 200. We take on a handful of searches at a time.",
    before: {
      from: "2016-05",
      text: "Placed backend and infrastructure engineers across Ontario.",
    },
    earlier: [
      {
        title: "Talent Coordinator",
        company: "Lakeside Systems",
        from: "2013-09",
        to: "2016-04",
      },
    ],
    studied: [2009, 2013],
    skills: [
      ["Technical recruiting", 52],
      ["Interviewing", 40],
      ["Candidate assessment", 27],
      ["Employer branding", 15],
      ["Negotiation", 13],
    ],
    viewed: [
      ["Simone Roy", "Recruiting lead at Fernhill"],
      ["Dev Malhotra", "Engineering manager at Stackyard"],
      ["Marcus Field", "Talent partner at Bluff Street"],
      ["Hannah Cole", "People operations consultant"],
    ],
  },
  oliver: {
    photo: true,
    pronouns: "He/Him",
    mutual: ["Nina Patel", "Iris Nolan", "Felix Amoah"],
    latest: { age: "6d", likes: 45, comments: 8, reposts: 1 },
    month: "05",
    now: "Operations, finance and customer onboarding.",
    before: {
      from: "2015-08",
      text: "Ran store operations for fourteen locations.",
    },
    studied: [2010, 2014],
    skills: [
      ["Operations", 25],
      ["Retail analytics", 18],
      ["Forecasting", 11],
    ],
    viewed: [
      ["Iris Nolan", "Retail operations director"],
      ["Felix Amoah", "Data lead at Stock & Shelf"],
    ],
  },
  priya: {
    photo: true,
    verified: true,
    pronouns: "She/Her",
    mutual: ["Nina Patel", "Aisha Rahman", "Tom Weller"],
    latest: { age: "1w", likes: 77, comments: 12, reposts: 2 },
    month: "01",
    now: "Product, customer calls and most of the support inbox.",
    before: {
      from: "2017-09",
      text: "Shift planning for care homes, from first prototype to 300 sites.",
    },
    studied: [2012, 2015],
    skills: [
      ["Product management", 30],
      ["User research", 21],
      ["Scheduling software", 12],
    ],
    viewed: [
      ["Aisha Rahman", "Practice manager and advisor"],
      ["Tom Weller", "Product lead at Carefold"],
    ],
  },
  dana: {
    mutual: ["Nina Patel", "Rowan Pike"],
    latest: { age: "3mo", likes: 12, comments: 4, reposts: 0 },
    month: "08",
    before: { from: "2020-03" },
    studied: [2012, 2016],
    skills: [
      ["Buying", 6],
      ["Inventory management", 4],
    ],
    viewed: [
      ["Rowan Pike", "Garden centre owner"],
      ["Joy Adler", "Buyer at Two Rivers Supply"],
    ],
  },
  eli: {
    photo: true,
    pronouns: "He/Him",
    mutual: ["Leo Martin", "Casey Duran"],
    latest: { age: "2w", likes: 38, comments: 6, reposts: 1 },
    month: "10",
    now: "Product and customers. We serve 140 crews in Texas and Oklahoma.",
    before: { from: "2015-03", text: "Kept 22 vans stocked and on time." },
    studied: [2009, 2013],
    skills: [
      ["Field operations", 19],
      ["Scheduling", 14],
      ["Customer research", 8],
    ],
    viewed: [
      ["Casey Duran", "Dispatch manager at Hill Country Air"],
      ["Luis Ortega", "Runs a two-van plumbing company"],
    ],
  },
  ana: {
    photo: true,
    pronouns: "She/Her",
    mutual: ["Alex Rivera", "Noor Saleh"],
    latest: { age: "1w", likes: 29, comments: 11, reposts: 0 },
    month: "09",
    before: { from: "2022-06" },
    studied: [2024, 2028],
    skills: [
      ["Prototyping", 5],
      ["Usability testing", 3],
    ],
    viewed: [
      ["Noor Saleh", "Design student at Orbit"],
      ["Peter Lund", "Tutor at Orbit School of Design"],
    ],
  },
  alex: {
    photo: true,
    verified: true,
    pronouns: "He/Him",
    mutual: ["Alex Rivera", "Bea Lindqvist"],
    latest: { age: "1d", likes: 266, comments: 49, reposts: 21 },
    month: "02",
    now: "Assistants for finance and operations teams. Eleven people in London.",
    before: {
      from: "2018-06",
      text: "Warehouse robots, then the software that scheduled them.",
    },
    studied: [2009, 2013],
    skills: [
      ["Product strategy", 47],
      ["Machine learning", 35],
      ["Fundraising", 16],
    ],
    viewed: [
      ["Bea Lindqvist", "Partner at Northmoor Ventures"],
      ["Sunil Das", "CTO at Twin"],
    ],
  },
};

const crest =
  "M12 2.5 20 5v7c0 5-3.4 7.8-8 9.5C7.4 19.8 4 17 4 12V5zM7 8.5v2.3h10V8.5zM10.9 12.5v5h2.2v-5z";
/** Made-up marks on a 24×24 grid: [background, foreground, path]. */
export const logos: Record<string, [string, string, string] | undefined> = {
  // LinkedIn's blank tile, for companies without a page.
  Unknown: ["#e9e5df", "#9db3c8", "M10 3h10v18H10zM4 12h9v9H4z"],
  Northline: ["#123c46", "#fff", "m12 4 6 16-6-4-6 4z"],
  Brightside: [
    "#f6bd45",
    "#3a2a00",
    "M6 16a6 6 0 0 1 12 0zM11 4.5h2v4h-2zM3.7 9l1.5-1.5L7.8 10l-1.5 1.5zM20.3 9l-1.5-1.5L16.2 10l1.5 1.5zM4 17.5h16v2H4z",
  ],
  Sparrow: [
    "#a23823",
    "#fff",
    "M3 7c5 0 7.5 2 8.5 4.5C12.5 8 15 6 18 6l3 2-3 1.2C18 15.5 14 19 8.5 19H4l4.5-3.2C5 14.5 3.2 11.5 3 7z",
  ],
  Fieldwork: [
    "#6a4277",
    "#fff",
    "M5 6h14v2.6H5zM5 10.7h9v2.6H5zM5 15.4h12V18H5z",
  ],
  Waypoint: [
    "#29468b",
    "#fff",
    "M12 3a6.5 6.5 0 0 1 6.5 6.5C18.5 14 12 21 12 21s-6.5-7-6.5-11.5A6.5 6.5 0 0 1 12 3zm0 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  ],
  Metric: [
    "#0f6b5c",
    "#fff",
    "M5 13h3.5v6H5zM10.2 9h3.5v10h-3.5zM15.5 5H19v14h-3.5z",
  ],
  June: ["#d9572b", "#fff", "M12 4a8 8 0 0 1 8 8h-8zM12 20a8 8 0 0 1-8-8h8z"],
  Branch: [
    "#1f7a45",
    "#fff",
    "M11 20v-6L5 9.2 6.5 7.2 11 10.8V4h2v8.8l4.5-3.6L19 11.2l-6 4.8v4z",
  ],
  Orbit: [
    "#23232b",
    "#f2d24b",
    "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 2.2a5.8 5.8 0 1 1 0 11.6 5.8 5.8 0 0 1 0-11.6zM12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z",
  ],
  Twin: [
    "#3b3fd8",
    "#fff",
    "M9 6a6 6 0 1 1 0 12A6 6 0 0 1 9 6zM15 6a6 6 0 1 1 0 12 6 6 0 0 1 0-12z",
  ],
  "Pine Press": ["#1f4d3a", "#fff", "m12 3 5 7h-3l4 6h-5v5h-2v-5H6l4-6H7z"],
  "Kern Studio": [
    "#e9e4da",
    "#1b1b1b",
    "M6.5 5h3v5.6L14 5h3.8l-5.9 6.7L18 19h-3.8l-4.7-5.9V19h-3z",
  ],
  "Harbour Talent": [
    "#0d3b66",
    "#fff",
    "M4 8.5c2.7-2.8 5.3-2.8 8 0s5.3 2.8 8 0v3c-2.7 2.8-5.3 2.8-8 0s-5.3-2.8-8 0zM4 14.5c2.7-2.8 5.3-2.8 8 0s5.3 2.8 8 0v3c-2.7 2.8-5.3 2.8-8 0s-5.3-2.8-8 0z",
  ],
  "Marlow Robotics": [
    "#1c1c1c",
    "#ff6a3d",
    "M5 19V6h2.8L12 12l4.2-6H19v13h-3v-7.5l-4 5.5-4-5.5V19z",
  ],
  "University of Leeds": ["#7b1e3a", "#fff", crest],
  "University of Texas at Austin": ["#b5561c", "#fff", crest],
  "Freie Universität Berlin": ["#2f6b3c", "#fff", crest],
  "University of Toronto": ["#1e3765", "#fff", crest],
  "McGill University": ["#b3262e", "#fff", crest],
  "University of Warwick": ["#4b2a73", "#fff", crest],
  "Portland State University": ["#4c6b1f", "#fff", crest],
  "Texas State University": ["#5a1f24", "#fff", crest],
  "Orbit School of Design": ["#23232b", "#f2d24b", crest],
  "University of Bristol": ["#a3222e", "#fff", crest],
};
