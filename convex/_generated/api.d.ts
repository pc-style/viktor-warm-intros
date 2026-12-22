/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as assistant from "../assistant.js";
import type * as calendar from "../calendar.js";
import type * as clock from "../clock.js";
import type * as conversation from "../conversation.js";
import type * as delivery from "../delivery.js";
import type * as demoProfiles from "../demoProfiles.js";
import type * as drafting from "../drafting.js";
import type * as guard from "../guard.js";
import type * as handoff from "../handoff.js";
import type * as http from "../http.js";
import type * as icp from "../icp.js";
import type * as intros from "../intros.js";
import type * as limits from "../limits.js";
import type * as model from "../model.js";
import type * as personas from "../personas.js";
import type * as proactive from "../proactive.js";
import type * as product from "../product.js";
import type * as provider from "../provider.js";
import type * as replies from "../replies.js";
import type * as roles from "../roles.js";
import type * as sales from "../sales.js";
import type * as targeting from "../targeting.js";
import type * as team from "../team.js";
import type * as time from "../time.js";
import type * as usage from "../usage.js";
import type * as voice from "../voice.js";
import type * as world_companies from "../world/companies.js";
import type * as world_network from "../world/network.js";
import type * as world_pages from "../world/pages.js";
import type * as world_people from "../world/people.js";
import type * as world_staff from "../world/staff.js";
import type * as world_voices from "../world/voices.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  assistant: typeof assistant;
  calendar: typeof calendar;
  clock: typeof clock;
  conversation: typeof conversation;
  delivery: typeof delivery;
  demoProfiles: typeof demoProfiles;
  drafting: typeof drafting;
  guard: typeof guard;
  handoff: typeof handoff;
  http: typeof http;
  icp: typeof icp;
  intros: typeof intros;
  limits: typeof limits;
  model: typeof model;
  personas: typeof personas;
  proactive: typeof proactive;
  product: typeof product;
  provider: typeof provider;
  replies: typeof replies;
  roles: typeof roles;
  sales: typeof sales;
  targeting: typeof targeting;
  team: typeof team;
  time: typeof time;
  usage: typeof usage;
  voice: typeof voice;
  "world/companies": typeof world_companies;
  "world/network": typeof world_network;
  "world/pages": typeof world_pages;
  "world/people": typeof world_people;
  "world/staff": typeof world_staff;
  "world/voices": typeof world_voices;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
