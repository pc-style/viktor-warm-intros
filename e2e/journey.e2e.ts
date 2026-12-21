import { expect, test as base } from "@playwright/test";
import { calendar } from "../convex/conversation";
import { question } from "./model.mjs";
import { Viktor } from "./viktor";

const test = base.extend<{ viktor: Viktor }>({
  viktor: async ({ page }, use) => {
    await page.goto("/");
    await use(new Viktor(page));
  },
});

test("an intro goes from LinkedIn to a booked call in the Sales inbox", async ({
  viktor,
}) => {
  const edited =
    "hey Maya! still doing the Friday updates by hand? thought of you.";
  const main = viktor.main();

  await test.step("connecting previews a model-written intro", async () => {
    await viktor.connect("Maya");
    await expect(main).toContainText(question);
  });

  await test.step("the LinkedIn profile opens and closes", async () => {
    await viktor.checkProfile("Maya Chen", "Northline");
  });

  await test.step("saving an edit replaces the intro", async () => {
    await viktor.editIntro("Maya", edited);
    await expect(main).not.toContainText(question);
  });

  await test.step("the approved reply leads to a booking", async () => {
    await viktor.send();
    await viktor.getReply();
    await viktor.approveReply();
    await viktor.book();
  });

  await test.step("Sales gets the whole thread, but no unsent intros", async () => {
    await viktor.openSales();
    await expect(main).toContainText("Maya Chen");
    await expect(main).toContainText("Booked");
    await expect(main).toContainText(edited);
    await expect(main).toContainText(calendar);
    await expect(main).not.toContainText("Jo Morris");
  });

  await test.step("keeping a thread private hides only that thread", async () => {
    await viktor.openDM();
    await viktor.expectScheduled("Jo");
    await viktor.send();
    await viktor.openSales();
    await expect(main).toContainText("Jo Morris");

    await viktor.openDM();
    await viktor.openThread("Jo Morris");
    await viktor.keepPrivate();
    await viktor.openSales();
    // An inbox that is still loading looks empty, so wait for the shared thread first.
    await expect(main).toContainText("Maya Chen");
    await expect(main).not.toContainText("Jo Morris");
  });
});

test("a skipped person is never contacted and the next one takes the slot", async ({
  viktor,
}) => {
  await viktor.connect("Maya");
  await viktor.skip("Maya", "Jo");
  await viktor.send();

  await viktor.openSales();
  await expect(viktor.main()).toContainText("Jo Morris");
  await expect(viktor.main()).not.toContainText("Maya Chen");
});

test("employees have separate queues and a reset clears them all", async ({
  viktor,
}) => {
  await viktor.connect("Maya");

  await test.step("Leo connects and gets his own referral", async () => {
    await viktor.switchTo("Leo Martin");
    await viktor.connect("Rosa");
    await expect(viktor.main()).not.toContainText("Maya Chen");
  });

  await test.step("Nina’s queue is still there", async () => {
    await viktor.switchTo("Nina Patel");
    await viktor.expectScheduled("Maya");
    await viktor.send();
  });

  await test.step("reset forgets the sent intro and both connections", async () => {
    await viktor.reset();
    await viktor.connect("Maya");
    await viktor.switchTo("Leo Martin");
    await viktor.connect("Rosa");
  });
});
