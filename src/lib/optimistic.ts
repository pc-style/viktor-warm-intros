import type { View } from "./live";

export type Intent = {
  op: string;
  person?: string;
  revision?: number;
  text?: string;
};
type Contact = NonNullable<View>["contacts"][number];

// Shows a click's result while the server confirms it. A newer revision from the
// server always wins, so a late confirmation can't replay an old guess.
export function predict(view: View, intent: Intent): View {
  if (!view) return view;
  const { op, person, revision, text = "" } = intent;
  if (op === "resume") return { ...view, paused: false };
  if (op === "pause")
    return {
      ...view,
      paused: true,
      contacts: view.contacts.map((c) =>
        ["Scheduled", "Preview ready", "Queued"].includes(c.status)
          ? { ...c, status: "Paused" }
          : c,
      ),
    };
  return {
    ...view,
    contacts: view.contacts.map((c) =>
      c.profile.id === person && c.revision === revision
        ? { ...c, ...change(c, op, text.trim()) }
        : c,
    ),
  };
}

function change(c: Contact, op: string, text: string): Partial<Contact> {
  const answered = { choices: [], ending: "", reminder: false },
    sending = { pending: "dispatching", status: "Sending…" } as const;
  switch (op) {
    case "private":
    case "share":
      return { private: op === "private" };
    case "skip":
      return { blocked: "Skipped", status: "Skipped", due: undefined };
    case "edit":
      return {
        opener: text,
        due: undefined,
        awaitingPreview: true,
        status: "Preview ready",
      };
    case "jump":
    case "timeout":
      return { ...sending, due: undefined, outgoing: c.opener };
    case "approve":
      return { ...answered, ...sending, outgoing: text };
    case "reject":
      return { ...answered, rejected: true, status: "Drafts rejected" };
    case "redraft":
      return {
        ...answered,
        drafting: true,
        source: undefined,
        due: undefined,
        awaitingPreview: false,
        status: c.revision ? "Drafting replies…" : "Writing intro…",
      };
    case "advance":
      return { typing: true };
    case "inbound":
      return {
        ...answered,
        typing: false,
        history: [
          ...c.history,
          { ...c.history.at(-1)!, body: text, incoming: true },
        ],
      };
    case "book":
      return { ...answered, booked: true, status: "Booked" };
    case "convert":
      return { won: true, status: "Customer" };
    default:
      return {};
  }
}
