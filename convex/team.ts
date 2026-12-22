import { v } from "convex/values";
import { staff } from "./world/staff.ts";

export const employee = v.string();
export type Employee = keyof typeof staff;
export const employees = Object.keys(staff) as Employee[];
export const team = Object.fromEntries(
  employees.map((id) => [id, staff[id].name]),
) as Record<Employee, string>;
