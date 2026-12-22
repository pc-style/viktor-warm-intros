import { v, type Infer } from "convex/values";
import {
  internalMutation,
  internalQuery,
  type ActionCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { z } from "zod";
import { companies } from "./targeting";
import { employee, team } from "./team";
import { details } from "./demoProfiles";
import { network as acquaintances } from "./world/network";
import { action } from "./_generated/server";
import { person } from "./schema";
import { readRoles } from "./roles";
export type Connection = Infer<typeof person>;
type Envelope = { account: string; recipient: string; key: Id<"attempts"> };
// TOPIC: Hot-swappable LinkedIn layer: the interface (provider, adapter, contract, plug in LinkedIn)
// WHY: Four calls are all the app knows about LinkedIn, so an adapter can change without
// touching the queue, limits or drafts.
interface Network {
  connect(identity: string, employee: string): Promise<string>;
  connections(account: string, employee: string): Promise<Connection[]>;
  send(ctx: ActionCtx, message: Envelope & { body: string }): Promise<string>;
  lookup(ctx: ActionCtx, message: Envelope): Promise<string | null>;
}
export function remoteMode() {
  const mode = process.env.INTRO_PROVIDER ?? "mock";
  if (mode !== "mock" && mode !== "gateway") throw Error("Unknown provider");
  return mode === "gateway";
}
// TOPIC: Kill switch for sending (OUTREACH_ENABLED, stop all messages, emergency stop)
// WHY: Checked when a send is claimed and again right before it leaves, so turning it off also
// stops queued messages. The gateway is off unless someone turns it on.
export function enabled(remote: boolean) {
  return (
    remote === remoteMode() &&
    (process.env.OUTREACH_ENABLED ?? (remote ? "false" : "true")) === "true"
  );
}
// The public demo has no accounts, so its server vouches for visitors with a shared
// secret. A backend on this machine stays open. A hosted one refuses calls without it.
const hosted = () =>
  !!process.env.INTRO_SERVER_SECRET ||
  !/^$|^http:\/\/(127\.0\.0\.1|localhost)\b/.test(
    process.env.CONVEX_CLOUD_URL ?? "",
  );
export const guarded = () => !remoteMode() && hosted();
export function requireServer(secret: string | undefined) {
  const expected = process.env.INTRO_SERVER_SECRET;
  if (hosted() && (!expected || secret !== expected))
    throw Error(expected ? "Unauthorized" : "Set INTRO_SERVER_SECRET");
}
export async function authorize(
  ctx: Pick<ActionCtx, "auth">,
  secret: string | undefined,
  token: string,
  name: string,
  sales = false,
) {
  if (!remoteMode()) {
    requireServer(secret);
    if (
      !Object.hasOwn(team, name) ||
      token.length < 32 ||
      token.startsWith("gateway:")
    )
      throw Error("Invalid demo workspace");
    return { token, identity: token };
  }
  const user = await ctx.auth.getUserIdentity();
  const binding =
    user && JSON.parse(process.env.INTRO_MEMBERS ?? "{}")[user.tokenIdentifier];
  if (
    !binding?.workspace ||
    (sales ? !binding.sales : binding.employee !== name)
  )
    throw Error("Unauthorized");
  return {
    token: `gateway:${binding.workspace}`,
    identity: user!.tokenIdentifier,
  };
}
// The prospects with hand-written profiles. Everyone else lives in world/.
const people = [
  ["maya", "Maya Chen", "Northline", "Founder", "Leo"],
  ["maya", "Maya Chen", "Northline", "Founder", "Nina"],
  ["jo", "Jo Morris", "Sparrow", "Sales lead", "Nina"],
  ["rosa", "Rosa Kim", "Fieldwork", "COO", "Leo"],
  ["ben", "Ben Cho", "Waypoint", "Founder", "Alex"],
  ["oliver", "Oliver Grant", "Metric", "COO", "Nina"],
  ["priya", "Priya Shah", "June", "Founder", "Nina"],
  ["dana", "Dana Kim", "Stealth startup", "Founder", "Nina"],
  ["eli", "Eli Foster", "Branch", "Founder", "Leo"],
  ["ana", "Ana Park", "Orbit", "Student", "Alex"],
  ["alex", "Alex West", "Twin", "CEO", "Alex"],
];
const profiles: Record<
  string,
  Pick<Connection, "signal" | "signalKind" | "signalDays"> & {
    about: string;
    location: string;
  }
> = {
  rosa: {
    signal:
      "Rosa’s latest post describes a quote that changed the research brief.",
    signalKind: "post",
    signalDays: 2,
    location: "Berlin, Germany",
    about:
      "I run operations for a research studio. After every round of interviews, we group customer quotes by theme and write a short brief for the product team.",
  },
  ben: {
    signal:
      "Waypoint is hiring someone to turn interview notes into shortlists.",
    signalKind: "hiring",
    signalDays: 9,
    location: "Toronto, Canada",
    about:
      "I run a small recruiting firm. On Mondays we turn interview notes into candidate shortlists for our clients.",
  },
  maya: {
    signal: "Maya just cut a nine-slide Friday report down to one page.",
    signalKind: "post",
    signalDays: 2,
    location: "London, United Kingdom",
    about:
      "I run a paid media agency. Every Friday we turn campaign numbers into a one-page update for each client.",
  },
  jo: {
    signal: "Jo spent an afternoon finding past briefs for a sponsor pitch.",
    signalKind: "post",
    signalDays: 2,
    location: "Austin, Texas",
    about:
      "I run newsletter partnerships. We build sponsorship proposals around each brand’s audience and past campaigns.",
  },
  oliver: {
    location: "Toronto, Canada",
    about:
      "I look after operations at Metric. We help retail teams see last week’s sales, stock and staffing in one place.",
  },
  priya: {
    location: "Berlin, Germany",
    about:
      "I started June after watching my mum run a clinic from three calendars. We make booking software for practices with fewer than ten people.",
  },
  dana: {
    location: "Portland, Oregon",
    about: "Between things. Previously a buyer for garden shops.",
  },
  eli: {
    location: "Austin, Texas",
    about:
      "I build scheduling tools at Branch for plumbers, electricians and everyone else who works out of a van.",
  },
  ana: {
    location: "Toronto, Canada",
    about:
      "Second-year student. I like paper prototypes and interviews that run over.",
  },
  alex: {
    location: "London, United Kingdom",
    about:
      "I run Twin. We build assistants that prepare the paperwork and leave the decision to a person.",
  },
};
// TOPIC: Simulated LinkedIn (mock, fake network, demo data, no real accounts)
// WHY: The demo must never message a real person. Sends only write a receipt to our own table.
const mock: Network = {
  connect: async (token, name) => `mock:${token}:${name}`,
  connections: async (_, owner) =>
    people
      .filter((row) => row[4] === owner)
      .map(([id, name, company, role, employee]): Connection => ({
        id,
        name,
        company,
        role,
        employee,
        ...profiles[id],
        details: details[id as keyof typeof details],
        shared:
          employee === "Nina" && id === "maya"
            ? "our Fridays at Brightside"
            : undefined,
        lastContactDays:
          employee === "Nina" && id === "maya"
            ? 19
            : id === "rosa"
              ? 36
              : id === "ben"
                ? 27
                : id === "jo"
                  ? 70
                  : undefined,
        facts: companies[company],
        suppression:
          id === "eli"
            ? "Opted out"
            : id === "priya"
              ? "Already contacted by a teammate"
              : undefined,
        workedTogether: employee === "Nina" && company === "Northline",
        overlapMonths: employee === "Nina" && id === "maya" ? 20 : undefined,
      }))
      .concat(acquaintances(owner)),
  send: (ctx, a) =>
    ctx.runMutation(internal.provider.accept, { attempt: a.key, body: a.body }),
  lookup: (ctx, { key }) =>
    ctx.runQuery(internal.provider.find, { attempt: key }),
};
async function request(path: string, payload: object) {
  const url = process.env.INTRO_GATEWAY_URL,
    secret = process.env.INTRO_GATEWAY_KEY;
  if (!url?.startsWith("https://") || !secret)
    throw Error("Missing gateway configuration");
  const res = await fetch(`${url}/${path}`, {
    method: "POST",
    redirect: "error",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw Error(`Network ${path} failed (${res.status})`);
  return res.json();
}
const id = z.string().trim().min(1);
// TOPIC: Real LinkedIn adapter (gateway, HTTP, production, integration)
// WHY: A separate service holds the LinkedIn logins and permissions. Every response is
// validated here, because it comes from outside. Contract: GATEWAY.md.
const gateway: Network = {
  connect: async (identity) =>
    id.parse((await request("connect", { identity })).account),
  connections: async (account, employee) => {
    const result: Connection[] = [];
    let cursor: string | undefined;
    const seen = new Set<string>();
    do {
      const page = z
        .object({ ids: z.array(id).max(50), nextCursor: id.nullish() })
        .parse(await request("connections", { account, cursor }));
      const ids = page.ids;
      if (result.length + ids.length > 500 || (cursor && seen.has(cursor)))
        throw Error("Invalid or oversized network");
      if (cursor) seen.add(cursor);
      cursor = page.nextCursor ?? undefined;
      if (!ids.length) {
        if (cursor) throw Error("Empty intermediate page");
        break;
      }
      const profiles = z
        .array(
          z
            .object({
              id,
              name: id,
              company: id,
              role: id,
              workedTogether: z.boolean(),
              facts: z
                .object({
                  task: id.optional(),
                  example: id.optional(),
                  overview: id.optional(),
                  sample: id.optional(),
                  exclude: id.optional(),
                  industry: id.optional(),
                  headcount: z.number().optional(),
                })
                .optional(),
            })
            .passthrough(),
        )
        .length(ids.length)
        .parse((await request("enrich", { account, ids })).profiles);
      const remaining = new Set(ids);
      for (const p of profiles) {
        if (!remaining.delete(p.id)) throw Error("Unexpected prospect");
        const fields = Object.fromEntries(
          Object.entries(p).filter(([key]) =>
            Object.hasOwn(person.fields, key),
          ),
        );
        result.push({ ...fields, employee } as Connection);
      }
    } while (cursor);
    return result;
  },
  send: async (_, message) =>
    id.parse((await request("send", message)).messageId),
  lookup: async (_, message) =>
    id.nullable().parse((await request("lookup", message)).messageId),
};
// TOPIC: Hot-swappable LinkedIn layer: the switch (provider, adapter, swap, INTRO_PROVIDER)
// WHY: One environment variable picks the adapter. Callers only see the Network interface, so
// swapping the simulator for real LinkedIn changes no other code.
export const network = () => (remoteMode() ? gateway : mock);
export const connect = action({
  args: {
    secret: v.optional(v.string()),
    ip: v.optional(v.string()),
    token: v.string(),
    employee,
    demoClock: v.optional(v.boolean()),
  },
  handler: async (
    ctx,
    { secret, ip, token, employee, demoClock },
  ): Promise<void> => {
    const scope = await authorize(ctx, secret, token, employee);
    const provider = network();
    const account = await provider.connect(scope.identity, employee);
    const profiles = await provider.connections(account, employee);
    const levelOf = await readRoles(
      ctx,
      scope.token,
      profiles.map((p) => p.role),
    );
    await ctx.runMutation(internal.intros.importNetwork, {
      token: scope.token,
      ip,
      employee,
      account,
      // Always ours: a level sent by the gateway is replaced.
      profiles: profiles.map((p) => ({ ...p, level: levelOf(p.role) })),
      remote: remoteMode(),
      demoClock,
    });
  },
});
// A second call really does create a second receipt. Deduplication belongs to our engine.
export const accept = internalMutation({
  args: { attempt: v.id("attempts"), body: v.string() },
  handler: (ctx, args) => ctx.db.insert("ledger", args),
});
export const find = internalQuery({
  args: { attempt: v.id("attempts") },
  handler: async (ctx, { attempt }) =>
    (
      await ctx.db
        .query("ledger")
        .withIndex("attempt", (q) => q.eq("attempt", attempt))
        .unique()
    )?._id ?? null,
});
