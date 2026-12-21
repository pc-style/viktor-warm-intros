import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite";
import adapter from "@sveltejs/adapter-node";
import staticAdapter from "@sveltejs/adapter-static";
const sandbox = process.env.VITE_SANDBOX === "true";
// Only our own files and SvelteKit's nonced script can run. hooks.server.ts adds the other headers.
const csp: NonNullable<Parameters<typeof sveltekit>[0]>["csp"] = {
  directives: {
    "default-src": ["self"],
    "style-src": ["self", "unsafe-inline"],
    "img-src": ["self", "data:"],
    "object-src": ["none"],
    "base-uri": ["none"],
    "form-action": ["self"],
  },
};
export default defineConfig({
  resolve: { alias: { "./_generated/server": new URL("./src/lib/registrations.ts", import.meta.url).pathname } },
  define: sandbox ? { global: "globalThis", "process.env": "{}" } : {},
  plugins: [{
    name: "explicit-sandbox-modules",
    enforce: "pre",
    transform(code,id) {
      if (id.endsWith("/convex-sandbox/dist/index.js")) return code.replace('import.meta.glob("../../../convex/**/*.*s")', '{}');
    }
  }, {
    // The browser sandbox bundles Convex functions. Remove their credential lookups from shipped files.
    name: "no-credentials-in-bundles",
    apply: "build",
    enforce: "pre",
    transform: (code,id) => id.includes("/convex/") ? code.replace(/process\.env\.\w*(?:KEY|SECRET|TOKEN)\b/g, "undefined") : undefined,
  }, sveltekit({ csp, adapter: sandbox ? staticAdapter({ fallback: "index.html", strict: false }) : adapter() })],
});
