import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import { calendar } from "../../convex/conversation";
import { callTime, type Timeline } from "./workspace";

export type Contact = NonNullable<
  FunctionReturnType<typeof api.intros.view>
>["contacts"][number];
export type Message = {
  id: string;
  at: number;
  text: string;
  quote?: string;
  draft?: boolean;
  contact?: Contact;
};
export const first = (c: Contact) => c.profile.name.split(" ")[0];

// Viktor's side of the DM. Every event is its own message at the time it happened, so
// nothing he already said turns into something else.
export function viktorMessages(contacts: Contact[], posts: Timeline["posts"]) {
  const list: Message[] = posts.map((p) => ({
    id: p._id,
    at: p.at,
    text: p.body,
    contact: contacts.find((c) => c.profile.id === p.person),
  }));
  for (const c of contacts) {
    const add = (id: string, at: number | undefined, text: string, rest = {}) =>
      at && list.push({ id: c._id + id, at, text, contact: c, ...rest });
    add("draft", c.offered, `I drafted a note to ${first(c)}.`, {
      draft: true,
      // Opening a draft starts its 15 minutes, so an unopened one isn't shown here.
      quote: c.awaitingPreview ? undefined : c.opener,
    });
    c.history.forEach((m, i) =>
      add(
        m._id,
        m.at,
        m.incoming
          ? `${first(c)} replied.`
          : !i
            ? `Sent to ${first(c)} from your LinkedIn. If there’s a reply, you’ll see it here.`
            : m.body.includes(calendar)
              ? `Sent your reply with Sam’s calendar. Waiting for ${first(c)} to pick a time.`
              : `Sent your reply to ${first(c)}.`,
        { quote: i || m.incoming ? m.body : undefined },
      ),
    );
    add(
      "booked",
      c.bookedAt,
      `${first(c)} booked a call with Sam${c.callAt ? ` for ${callTime(c.callAt)}` : ""}. He’ll take it from here.`,
    );
    add(
      "won",
      c.wonAt,
      `${c.profile.company} became a customer. Your referral earned $100 in demo credit.`,
    );
  }
  // Posts come first in the list, so a digest stays above the draft it announces.
  return list.sort((a, b) => a.at - b.at);
}
