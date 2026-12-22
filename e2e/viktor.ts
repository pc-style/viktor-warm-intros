import { expect, type Page } from "@playwright/test";

// Every label and step the journeys use. When one is renamed, moves or gains a step, change it
// here and nowhere else.
//
// The page ignores clicks while it loads or saves, and shows a change before it is saved. Click
// with press(), which waits for the save.
export class Viktor {
  constructor(private readonly page: Page) {}

  main = () => this.page.getByRole("main");
  private button = (name: string | RegExp) =>
    this.page.getByRole("button", { name });
  private async press(name: string | RegExp) {
    // Disabled for as long as the page is busy.
    await expect(this.button("Reset demo")).toBeEnabled();
    await this.button(name).click();
  }

  async open() {
    await this.page.goto("/");
    await this.press("I’ll look around");
  }
  // People are named by first name here because that is what the Skip button says.
  async connect(next: string) {
    await this.press(/^Connect/);
    await this.press("Allow");
    await this.expectScheduled(next);
  }
  // Only the person whose intro is next can be skipped. The countdown starts once the server
  // knows the draft was on screen.
  async expectScheduled(name: string) {
    await expect(this.button(`Skip ${name}`)).toBeVisible();
    await expect(this.main()).toContainText(/I’ll send this at 10:3\d AM/);
  }
  async skip(name: string, next: string) {
    await this.press(`Skip ${name}`);
    await this.expectScheduled(next);
  }
  async editIntro(name: string, text: string) {
    const editor = this.page.getByRole("textbox", { name: "Introduction" });
    await this.press("Edit intro");
    await expect(editor).toHaveValue(new RegExp(name));
    await editor.fill(text);
    await this.press("Save draft");
    await expect(this.main()).toContainText(text);
    await this.expectScheduled(name);
  }
  async checkProfile(name: string, company: string) {
    const profile = this.page.getByRole("dialog", { name: /LinkedIn/ });
    await this.press(/LinkedIn profile/);
    await expect(profile.getByRole("heading", { name })).toBeVisible();
    await expect(profile).toContainText(company);
    await this.press(/Back to Viktor/);
    await expect(profile).toBeHidden();
  }

  // The demo clock's button names the next thing that happens and moves the clock there.
  private skipTo = (next: "send" | "reply" | "booking" | "Friday") =>
    new RegExp(`^Skip to ${next}`);
  async send() {
    await this.press(this.skipTo("send"));
    await expect(this.button(this.skipTo("reply"))).toBeVisible();
  }
  async getReply() {
    await this.press(this.skipTo("reply"));
    await expect(this.button(/^Approve/)).toBeVisible();
    await expect(this.main()).toContainText("AI draft");
  }
  async approveReply() {
    await this.press(/^Approve/);
    await expect(this.button(this.skipTo("booking"))).toBeVisible();
  }
  async book() {
    await this.press(this.skipTo("booking"));
    await expect(this.main()).toContainText(/booked a call with Sam/);
  }
  // Openers are a day apart, so the next person comes with Friday's morning post.
  async nextMorning(name: string) {
    await this.press(this.skipTo("Friday"));
    await expect(this.main()).toContainText("Morning, Nina.");
    await this.expectScheduled(name);
  }

  openDM = () => this.press("Viktor DM");
  openThread = (name: string) => this.press(new RegExp(`^${name} · `));
  // Opens the thread of someone Sales can see. The list may sit outside the main panel, so look
  // for anyone who should be hidden on the whole page.
  async openSales(shared: string, hidden?: string) {
    await this.press("Sales inbox");
    // The DM lists the same people, so make sure it is gone.
    await expect(
      this.page.getByRole("textbox", { name: "Message Viktor" }),
    ).toBeHidden();
    // An inbox that is still loading looks empty, so this has to come before the hidden check.
    await this.button(shared).first().click();
    if (hidden)
      await expect(this.page.locator("body")).not.toContainText(hidden);
  }
  async keepPrivate() {
    await this.press("Keep private");
    await expect(this.button("Share with Sales")).toBeVisible();
  }

  async switchTo(employee: string) {
    await this.page
      .getByRole("combobox", { name: /employee/i })
      .selectOption({ label: employee });
  }
  async reset() {
    await this.press("Reset demo");
    await expect(this.button(/^Connect/)).toBeVisible();
  }
}
