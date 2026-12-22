import { v } from "convex/values";

// Pure, so pages that only need the names don’t bundle Convex validators.
export const employee = /* @__PURE__ */ v.string();
export const team = {
  Nina: "Nina Patel",
  Leo: "Leo Martin",
  Alex: "Alex Rivera",
};
export type Employee = keyof typeof team;
export const employees = Object.keys(team) as Employee[];
