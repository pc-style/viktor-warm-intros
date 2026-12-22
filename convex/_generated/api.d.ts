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
import type * as clock from "../clock.js";
import type * as conversation from "../conversation.js";
import type * as delivery from "../delivery.js";
import type * as demoProfiles from "../demoProfiles.js";
import type * as drafting from "../drafting.js";
import type * as http from "../http.js";
import type * as intros from "../intros.js";
import type * as model from "../model.js";
import type * as proactive from "../proactive.js";
import type * as provider from "../provider.js";
import type * as targeting from "../targeting.js";
import type * as team from "../team.js";
import type * as time from "../time.js";
import type * as voice from "../voice.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  assistant: typeof assistant;
  clock: typeof clock;
  conversation: typeof conversation;
  delivery: typeof delivery;
  demoProfiles: typeof demoProfiles;
  drafting: typeof drafting;
  http: typeof http;
  intros: typeof intros;
  model: typeof model;
  proactive: typeof proactive;
  provider: typeof provider;
  targeting: typeof targeting;
  team: typeof team;
  time: typeof time;
  voice: typeof voice;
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

export declare const components: {};
