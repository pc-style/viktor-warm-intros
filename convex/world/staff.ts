// Everyone here is fictional. Sam Lee, who takes the calls, completes the team of 40.
import type { Circle, Employer, School } from "./people.ts";

type Coworker = {
  name: string;
  role: string;
  joined: string;
  city: string;
  // Who they know: people from the same former employers, school and communities.
  previous: Employer[];
  school: School;
  circles: Circle[];
};

// prettier-ignore
export const staff = {
  Nina: { name: "Nina Patel", role: "Product Marketing Manager", joined: "March 2024", city: "London", previous: ["Brightside"], school: "aldermoor", circles: ["letters", "agency"] },
  Leo: { name: "Leo Martin", role: "Customer Success Lead", joined: "September 2023", city: "Berlin", previous: ["Mosswick Learning"], school: "lindenau", circles: ["supper", "swap"] },
  Alex: { name: "Alex Rivera", role: "Product Engineer", joined: "January 2024", city: "Toronto", previous: ["Ferrous Fox"], school: "mirov", circles: ["queue", "talent"] },
  Omar: { name: "Omar Haddad", role: "Account Executive", joined: "February 2025", city: "Lisbon", previous: ["Kitewire Mobile", "Copperthrift"], school: "quayside", circles: ["revenue"] },
  Zoe: { name: "Zoe Lindgren", role: "Product Designer", joined: "June 2024", city: "Stockholm", previous: ["Nightjar Arcade", "Lampthicket"], school: "stellan", circles: ["pixel"] },
  Anika: { name: "Anika Rao", role: "Product Manager", joined: "November 2023", city: "London", previous: ["Glasswren Analytics", "Cobaltine Health"], school: "aldermoor", circles: ["supper"] },
  Tomasz: { name: "Tomasz Wilk", role: "Backend Engineer", joined: "April 2024", city: "Warsaw", previous: ["Stackpole & Reed", "Haldenbot"], school: "mirov", circles: ["queue"] },
  Grace: { name: "Grace Okafor", role: "Head of People", joined: "August 2023", city: "London", previous: ["Harbour Talent", "Oakmere Mutual"], school: "dunmarrow", circles: ["talent"] },
  Mateo: { name: "Mateo Cruz", role: "Solutions Engineer", joined: "October 2024", city: "Barcelona", previous: ["Billquince", "Kitewire Mobile"], school: "solverde", circles: ["revenue"] },
  Hana: { name: "Hana Sato", role: "Data Analyst", joined: "May 2025", city: "Toronto", previous: ["Glasswren Analytics"], school: "kestrel", circles: ["swap", "run"] },
  Felix: { name: "Felix Brandt", role: "Staff Engineer", joined: "July 2023", city: "Berlin", previous: ["Haldenbot", "Ferrous Fox"], school: "lindenau", circles: ["queue"] },
  Ivy: { name: "Ivy Thornton", role: "Content Marketer", joined: "January 2025", city: "Bristol", previous: ["Pine Press", "Wren & Fable"], school: "bexcombe", circles: ["draft"] },
  Dev: { name: "Dev Malhotra", role: "Machine Learning Engineer", joined: "December 2023", city: "Bengaluru", previous: ["Cobaltine Health", "Stackpole & Reed"], school: "northfield", circles: ["queue"] },
  Clara: { name: "Clara Novak", role: "Support Lead", joined: "February 2024", city: "Warsaw", previous: ["Saltmarsh Getaways", "Marigold Basket"], school: "vasterby", circles: ["switchboard"] },
  Jonah: { name: "Jonah Weiss", role: "Account Executive", joined: "March 2025", city: "New York", previous: ["Stackpole & Reed", "Blue Egret Consulting"], school: "corrigan", circles: ["revenue"] },
  Lucia: { name: "Lucia Ferri", role: "Events Manager", joined: "May 2026", city: "Milan", previous: ["Saltmarsh Getaways"], school: "monteluna", circles: ["supper", "draft"] },
  Kofi: { name: "Kofi Mensah", role: "Frontend Engineer", joined: "August 2024", city: "London", previous: ["Lampthicket", "Copperthrift"], school: "elwin", circles: ["queue"] },
  Elena: { name: "Elena Petrova", role: "Finance Manager", joined: "October 2023", city: "Berlin", previous: ["Billquince", "Oakmere Mutual"], school: "quayside", circles: ["supper"] },
  Marcus: { name: "Marcus Bell", role: "VP Sales", joined: "May 2024", city: "Austin", previous: ["Yokehaul", "Stackpole & Reed"], school: "ridgeline", circles: ["revenue"] },
  Yuki: { name: "Yuki Tanaka", role: "QA Engineer", joined: "June 2025", city: "Toronto", previous: ["Nightjar Arcade", "Mosswick Learning"], school: "northfield", circles: ["climb"] },
  Rafael: { name: "Rafael Costa", role: "Growth Marketer", joined: "April 2025", city: "Lisbon", previous: ["Fennel & Thistle", "Marigold Basket"], school: "solverde", circles: ["letters"] },
  Siobhan: { name: "Siobhan Walsh", role: "Legal Counsel", joined: "January 2026", city: "Dublin", previous: ["Oakmere Mutual", "Tidewell Power"], school: "tamsin", circles: ["run"] },
  Theo: { name: "Theo Laurent", role: "Brand Designer", joined: "July 2024", city: "Paris", previous: ["Brightside", "Fennel & Thistle"], school: "stellan", circles: ["pixel"] },
  Aisha: { name: "Aisha Karim", role: "Customer Success Manager", joined: "November 2024", city: "London", previous: ["Kitewire Mobile", "Mosswick Learning"], school: "dunmarrow", circles: ["switchboard"] },
  Magnus: { name: "Magnus Dahl", role: "Infrastructure Engineer", joined: "February 2024", city: "Copenhagen", previous: ["Tidewell Power", "Yokehaul"], school: "vasterby", circles: ["climb"] },
  Naomi: { name: "Naomi Fischer", role: "Recruiter", joined: "August 2025", city: "Berlin", previous: ["Harbour Talent", "Kern Studio"], school: "lindenau", circles: ["talent"] },
  Diego: { name: "Diego Herrera", role: "Partnerships Manager", joined: "March 2025", city: "Austin", previous: ["Yokehaul", "Fennel & Thistle"], school: "ridgeline", circles: ["agency"] },
  Ruth: { name: "Ruth Abara", role: "Operations Coordinator", joined: "June 2026", city: "Manchester", previous: ["Blue Egret Consulting", "Cobaltine Health"], school: "elwin", circles: ["supper"] },
  Callum: { name: "Callum Reid", role: "Mobile Engineer", joined: "May 2025", city: "Edinburgh", previous: ["Copperthrift", "Nightjar Arcade"], school: "bexcombe", circles: ["climb"] },
  Mei: { name: "Mei Huang", role: "Research Scientist", joined: "January 2025", city: "Toronto", previous: ["Haldenbot"], school: "kestrel", circles: ["swap", "queue"] },
  Sofia: { name: "Sofia Almeida", role: "Community Manager", joined: "June 2025", city: "Lisbon", previous: ["Pine Press", "Saltmarsh Getaways"], school: "monteluna", circles: ["letters"] },
  Piotr: { name: "Piotr Zielony", role: "Security Engineer", joined: "September 2024", city: "Warsaw", previous: ["Kitewire Mobile", "Ferrous Fox"], school: "mirov", circles: ["climb"] },
  Hugo: { name: "Hugo Blom", role: "Revenue Operations Manager", joined: "December 2024", city: "Amsterdam", previous: ["Billquince", "Marigold Basket"], school: "quayside", circles: ["revenue"] },
  Tess: { name: "Tess Carver", role: "Technical Writer", joined: "April 2025", city: "Denver", previous: ["Pine Press", "Ferrous Fox"], school: "ridgeline", circles: ["draft"] },
  Ravi: { name: "Ravi Nair", role: "Engineering Manager", joined: "October 2023", city: "London", previous: ["Glasswren Analytics", "Copperthrift"], school: "northfield", circles: ["run"] },
  Ingrid: { name: "Ingrid Solberg", role: "UX Researcher", joined: "March 2024", city: "Copenhagen", previous: ["Kern Studio", "Cobaltine Health"], school: "vasterby", circles: ["swap"] },
  Amir: { name: "Amir Rahimi", role: "Platform Engineer", joined: "March 2026", city: "Toronto", previous: ["Haldenbot", "Tidewell Power"], school: "kestrel", circles: ["queue"] },
  Bella: { name: "Bella Quinn", role: "Sales Development Rep", joined: "September 2026", city: "Austin", previous: ["Wren & Fable", "Blue Egret Consulting"], school: "corrigan", circles: ["revenue"] },
  Noah: { name: "Noah Adler", role: "Integrations Engineer", joined: "November 2026", city: "New York", previous: ["Lampthicket", "Billquince"], school: "tamsin", circles: ["draft"] },
} satisfies Record<string, Coworker>;
