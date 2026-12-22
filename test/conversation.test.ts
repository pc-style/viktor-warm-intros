import { expect, test } from "vitest";
import { decision } from "../convex/conversation";
import { replies, calendar, select } from "../convex/targeting";

test.each([
  "No worries, let’s schedule a call next week",
  "Can you do Tuesday at 3?",
  "Yes! Let's book a call, here's my email",
  "Can we schedule a call? Also what’s the pricing?",
  "I’d love early access, can we set up a call?",
  "I am interested!",
  "Interested! What times work for you next week?",
  "Not interested in another dashboard, but I’d love to see a demo",
  "No thanks needed! Can we schedule a demo?",
])("offers a handoff for %s", (text) => {
  const options = replies(text, false, "Nina");
  expect(options).toHaveLength(3);
  for (const line of options) expect(line).toContain(calendar);
});
test.each([
  "Please take me off your list.",
  "Please stop. Can we schedule a demo?",
  "Please do not reach out again",
  "Take us off the mailing list",
  "I’m going to pass",
  "No more messages please",
])("stops on %s", (text) => expect(replies(text, false, "Nina")).toEqual([]));
test.each([
  "Can you send me the link to the case study?",
  "Interested but not in a call",
  "Sounds good, I’d prefer an email",
  "Interested! Can you send me a link to your website?",
  "Can you send me a link to your site?",
  "We have a call booked with Sam.",
  "Just a sample here, no call please",
  "I don’t want to book a call",
  "Can you send me a link to the report?",
])("does not pitch a meeting for %s", (text) =>
  expect(replies(text, false, "Nina").join(" ")).not.toContain(calendar),
);
test("only resends by request", () => {
  expect(replies("Could you resend the link?", true, "Nina")[0]).toContain(
    calendar,
  );
  expect(replies("Great, thanks!", true, "Nina").join(" ")).not.toContain(
    calendar,
  );
});
test.each([
  "Founder, ex-Google",
  "Founder | Former McKinsey",
  "Owner",
  "Managing Director",
  "President",
  "CRO",
  "VP of Sales",
])("recognizes current role: %s", (role) =>
  expect(selection(role).blocked).toBeNull(),
);
test.each([
  "Advisor to the CEO",
  "Former CEO",
  "Office of the Founder",
  "Student and founder",
  "Assistant to the president",
])("holds: %s", (role) => expect(selection(role).blocked).toBeTruthy());
function selection(role: string) {
  return select([
    {
      name: "Sam",
      id: "s",
      employee: "Alex",
      role,
      company: "Example",
      workedTogether: false,
      facts: { task: "briefs", example: "draft briefs" },
    },
  ])[0];
}
test.each([
  [
    "Which part does it handle best, the audience fit or the pricing tiers?",
    "question",
  ],
  ["What are your pricing tiers?", "pricing"],
  ["What’s the pricing like?", "pricing"],
  ["How much is it?", "pricing"],
  ["how much for a team of five", "pricing"],
  ["How much would we pay per month?", "pricing"],
  ["How much do the drafts need to be tailored to each brand?", "question"],
])("tells their pricing from ours: %s", (text, topic) =>
  expect(decision(text).topic).toBe(topic),
);
test.each([
  "I would need to know whether interview notes stay within your own systems.",
  "Our notes cannot leave the studio.",
  "What about data residency?",
])("answers where notes are kept with approved lines only: %s", (text) =>
  expect(decision(text).topic).toBe("privacy"),
);
