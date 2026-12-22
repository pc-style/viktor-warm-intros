import { expect, type Page } from "@playwright/test";

// Every label and step the journeys use. When one is renamed, moves or gains a step, change it
// here and nowhere else.
//
// The page ignores clicks while it loads or saves, so a step that changes something ends by
// waiting until the change shows.
export class Viktor {
  constructor(private readonly page: Page) {}

  main = () => this.page.getByRole("main");
  private button = (name: string | RegExp) =>
    this.page.getByRole("button", { name });

  open = () => this.page.goto("/");
  // People are named by first name here because that is what the Skip button says.
  async connect(next: string) {
    await this.button(/^Connect/).click();
    await this.expectScheduled(next);
  }
  // Only the person whose intro is next can be skipped. The countdown starts once the server
  // knows the draft was on screen. One intro goes out per UTC day, so after the first the
  // wording depends on the time: "in 15 min" or "on Wed 12:19 AM".
  async expectScheduled(name: string) {
    await expect(this.button(`Skip ${name}`)).toBeVisible();
    await expect(this.main()).toContainText(/I’ll send this (in|on) /);
  }
  async skip(name: string, next: string) {
    await this.button(`Skip ${name}`).click();
    await this.expectScheduled(next);
  }
  async editIntro(name: string, text: string) {
    const editor = this.page.getByRole("textbox", { name: "Introduction" });
    await this.button("Edit intro").click();
    await expect(editor).toHaveValue(new RegExp(name));
    await editor.fill(text);
    await this.button("Save draft").click();
    await expect(this.main()).toContainText(text);
    await this.expectScheduled(name);
  }
  async checkProfile(name: string, company: string) {
    const profile = this.page.getByRole("dialog", { name: /LinkedIn/ });
    await this.button(/LinkedIn profile/).click();
    await expect(profile.getByRole("heading", { name })).toBeVisible();
    await expect(profile).toContainText(company);
    await this.button(/Back to Viktor/).click();
    await expect(profile).toBeHidden();
  }

  // The demo's shortcuts past each wait. A shortcut shows up once the step before it is done.
  private jump = (to: "send" | "reply" | "booking") =>
    this.button(new RegExp(`^Jump to ${to}`));
  async send() {
    await this.jump("send").click();
    await expect(this.jump("reply")).toBeVisible();
  }
  async getReply() {
    await this.jump("reply").click();
    await expect(this.button(/^Approve/)).toBeVisible();
    // Not a template: the suggestions came from the model.
    await expect(this.main()).toContainText(/AI-ranked replies|AI draft/);
  }
  async approveReply() {
    await this.button(/^Approve/).click();
    await expect(this.jump("booking")).toBeVisible();
  }
  async book() {
    await this.jump("booking").click();
    await expect(this.main()).toContainText(/booked( a call)? with Sam/i);
  }

  // Back in the DM, Viktor moves on to the next person.
  async nextIntro(name: string) {
    await this.button("Viktor DM").click();
    await this.expectScheduled(name);
  }
  // Opens the thread of someone Sales can see. The list may sit outside the main panel, so look
  // for anyone who should be hidden on the whole page.
  async openSales(shared: string, hidden: string) {
    await this.button("Sales inbox").click();
    // The DM lists the same people, so make sure it is gone.
    await expect(
      this.page.getByRole("textbox", { name: "Message Viktor" }),
    ).toBeHidden();
    // An inbox that is still loading looks empty, so this has to come before the hidden check.
    await this.button(shared).first().click();
    await expect(this.page.locator("body")).not.toContainText(hidden);
  }
  async keepPrivate() {
    await this.button("Keep private").click();
    await expect(this.button("Share with Sales")).toBeVisible();
  }

  private async openDemoControls() {
    const toggle = this.button("Demo controls");
    if ((await toggle.getAttribute("aria-expanded")) !== "true")
      await toggle.click();
  }
  async switchTo(employee: string) {
    await this.openDemoControls();
    await this.page
      .getByRole("combobox", { name: /employee/i })
      .selectOption({ label: employee });
  }
  async reset() {
    await this.openDemoControls();
    await this.button("Reset").click();
    await expect(this.button(/^Connect/)).toBeVisible();
  }
}
