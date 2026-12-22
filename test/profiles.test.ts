import { expect, test } from "vitest";
import { pages } from "../convex/demoProfiles";
import { network } from "../convex/provider";
import { employees } from "../convex/team";

// The LinkedIn page marks `quote` in the first two posts and drops it silently when it's missing.
test("every prospect has a LinkedIn page that shows the signal Viktor used", async () => {
  const people = (
    await Promise.all(employees.map((e) => network().connections("", e)))
  ).flat();
  expect(people.length).toBeGreaterThan(0);
  for (const p of people) {
    // Derived in world/pages.ts and tested in world.test.ts.
    if (p.met) continue;
    const page = pages[p.id];
    expect(page && p.details && p.about && p.location, p.name).toBeTruthy();
    if (!p.signal) continue;
    const visible = [p.details!.post, page!.older?.[0].text].join("\n");
    expect(page!.quote, p.name).toBeTruthy();
    expect(visible, p.name).toContain(page!.quote);
  }
});
