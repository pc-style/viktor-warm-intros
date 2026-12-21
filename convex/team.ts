import { v } from "convex/values";

export const employee = v.string();
export const team = {
  Nina: "Nina Patel",
  Leo: "Leo Martin",
  Alex: "Alex Rivera",
};
export type Employee = keyof typeof team;
export const employees = Object.keys(team) as Employee[];
