import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig, loadEnv } from "vite";
import nodeAdapter from "@sveltejs/adapter-node";
import vercelAdapter from "@sveltejs/adapter-vercel";

// The browser attaches BotID headers and the server checks them, so one flag controls both.
process.env.VITE_BOTID = String(!!process.env.VERCEL);
export default defineConfig(({ mode }) => {
  // The build fixes the mode, so the page and /demo can't disagree about it.
  // Without a Convex URL, the page runs the workflow in the browser instead.
  const convexUrl = loadEnv(mode, process.cwd(), "PUBLIC_").PUBLIC_CONVEX_URL;
  return {
    resolve: {
      alias: {
        "./_generated/server": new URL(
          "./src/lib/registrations.ts",
          import.meta.url,
        ).pathname,
      },
    },
    define: {
      "import.meta.env.VITE_SANDBOX": JSON.stringify(String(!convexUrl)),
    },
    environments: {
      // Convex functions read process.env. The browser copy must never see one.
      client: { define: { global: "globalThis", "process.env": "{}" } },
      ssr: {
        define: convexUrl
          ? { "process.env.PUBLIC_CONVEX_URL": JSON.stringify(convexUrl) }
          : {},
      },
    },
    plugins: [
      {
        name: "explicit-sandbox-modules",
        enforce: "pre",
        transform(code, id) {
          if (id.endsWith("/convex-sandbox/dist/index.js"))
            return code.replace(
              'import.meta.glob("../../../convex/**/*.*s")',
              "{}",
            );
        },
      },
      sveltekit({
        // The page waits up to 25 seconds for an answer. Convex runs in US East.
        adapter: process.env.VERCEL
          ? vercelAdapter({ maxDuration: 30, regions: ["iad1"] })
          : nodeAdapter(),
      }),
    ],
  };
});
