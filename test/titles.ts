import type { TestConvex } from "convex-test";
import { internal } from "../convex/_generated/api";
import { network } from "../convex/provider";
import { target } from "../convex/roles";
import type schema from "../convex/schema";
import { levelOf } from "../convex/targeting";
import { icp } from "../convex/icp";
import { team } from "../convex/team";

// Saves every demo job title, as a hosted backend has after its first visitor, so
// connecting makes no model call.
export async function knowTitles(t: TestConvex<typeof schema>) {
  const people = await Promise.all(
    Object.keys(team).map((name) => network().connections("", name)),
  );
  const roles = new Map(
    people
      .flat()
      .map((p) => [p.role.trim().toLowerCase(), levelOf(p, icp)!] as const),
  );
  await t.mutation(internal.roles.remember, {
    target,
    roles: [...roles].map(([title, level]) => ({ title, level })),
  });
}
