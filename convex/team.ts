import { v } from "convex/values";
import { staff } from "./world/staff.ts";

// Pure, so pages that only need the names don’t bundle Convex validators.
export const employee = /* @__PURE__ */ v.string();
export type Employee = keyof typeof staff;
export const employees = Object.keys(staff) as Employee[];
export const team = Object.fromEntries(
  employees.map((id) => [id, staff[id].name]),
) as Record<Employee, string>;
