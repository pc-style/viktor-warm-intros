import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite";
import adapter from "@sveltejs/adapter-node";
import staticAdapter from "@sveltejs/adapter-static";
const sandbox = process.env.VITE_SANDBOX === "true";
// The browser attaches BotID headers and the server checks them, so one flag controls both.
process.env.VITE_BOTID = String(!!process.env.VERCEL);
export default defineConfig({
  resolve: { alias: { "./_generated/server": new URL("./src/lib/registrations.ts", import.meta.url).pathname } },
  define: sandbox ? { global: "globalThis", "process.env": "{}" } : {},
  plugins: [{
    name: "explicit-sandbox-modules",
    enforce: "pre",
    transform(code,id) {
      if (id.endsWith("/convex-sandbox/dist/index.js")) return code.replace('import.meta.glob("../../../convex/**/*.*s")', '{}');
    }
  }, sveltekit({ adapter: sandbox ? staticAdapter({ fallback: "index.html", strict: false }) : adapter() })],
});
