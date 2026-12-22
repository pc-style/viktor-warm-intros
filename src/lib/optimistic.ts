import { explain } from "../../convex/targeting";
import type { View } from "./live";
import { demo } from "./time.svelte";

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
      return {
        blocked: "Skipped",
        status: "Skipped",
        stage: "Closed",
        due: undefined,
        drafting: false,
        why: explain(c.profile, "Skipped"),
      };
    case "unskip":
      return {
        blocked: null,
        status: "Queued",
        why: explain(c.profile, null),
      };
    case "edit":
      return {
        opener: text,
        due: undefined,
        awaitingPreview: true,
        source: "employee",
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
        awaitingPreview: undefined,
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
          {
            ...c.history.at(-1)!,
            // The list is keyed by ID, and the server hasn't made one yet.
            _id: `sending:${c.revision}` as Contact["history"][number]["_id"],
            at: demo.now,
            body: text,
            incoming: true,
          },
        ],
      };
    case "book":
      return {
        ...answered,
        booked: true,
        status: "Booked",
        stage: "Booked",
        // Viktor writes Sam's summary next, unless the thread is private.
        briefing: !c.private && !c.briefed,
      };
    case "convert":
    case "won":
      return { won: true, status: "Customer", stage: "Won" };
    case "paid":
      return { paidAt: demo.now };
    default:
      return {};
  }
}
