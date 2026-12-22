import axe from "axe-core";
import { JSDOM } from "jsdom";
import type { ComponentProps } from "svelte";
import { render } from "svelte/server";
import { expect, test } from "vitest";
import { details } from "../convex/demoProfiles";
import LinkedIn from "../src/lib/LinkedIn.svelte";
import Page from "../src/routes/+page.svelte";

// jsdom has no layout, so axe can't judge contrast here. Check that in a browser.
async function violations(body: string) {
  const { window } = new JSDOM(
    `<!doctype html><html lang="en"><title>Warm intros</title><body>${body}</body></html>`,
  );
  const { violations } = await axe.run(window.document.documentElement, {
    rules: { "color-contrast": { enabled: false } },
  });
  return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html}`));
}

test("the Slack workspace has no axe violations", async () => {
  expect(await violations(render(Page).body)).toEqual([]);
});

test("the LinkedIn profile has no axe violations", async () => {
  type Contact = ComponentProps<typeof LinkedIn>["contact"];
  const profile: Contact["profile"] = {
    id: "maya",
    name: "Maya Chen",
    role: "Founder",
    company: "Northline",
    location: "London",
    employee: "Nina",
    workedTogether: true,
    about: "I run a paid media agency.",
    details: details.maya,
  };
  // Only the fields the profile reads.
  const contact = {
    _id: "maya",
    profile,
    reason: "You worked together at Brightside.",
    blocked: null,
    history: [],
  } as unknown as Contact;
  const { body } = render(LinkedIn, {
    props: {
      contact,
      contacts: [contact],
      viewer: "Nina Patel",
      open() {},
      discuss() {},
      close() {},
    },
  });
  // showModal() only runs in a browser, and axe skips a closed dialog.
  expect(await violations(body.replace("<dialog", "<dialog open"))).toEqual([]);
});
