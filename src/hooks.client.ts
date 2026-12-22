import { initBotId } from "botid/client/core";

export function init() {
  if (import.meta.env.VITE_BOTID === "true")
    initBotId({ protect: [{ path: "/demo", method: "POST" }] });
}
