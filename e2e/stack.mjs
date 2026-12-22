// Builds the app and starts what it needs: the mock model and a throwaway Convex backend.
import { spawn } from "node:child_process";
import {
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { apiKey, server } from "./model.mjs";

const { APP_PORT, CONVEX_PORT, MODEL_PORT } = process.env;
const root = fileURLToPath(new URL("..", import.meta.url));
// Running the CLI from its own directory keeps its state and .env.local away from yours.
const dir = `${root}.convex/e2e`;
const convex = `"${root}node_modules/.bin/convex"`;
const model = `http://127.0.0.1:${MODEL_PORT}`;

rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const write = (name, text) => writeFileSync(`${dir}/${name}`, text);
write(
  "package.json",
  JSON.stringify({ private: true, dependencies: { convex: "*" } }),
);
write(
  "convex.json",
  JSON.stringify({ functions: "../../convex/", aiFiles: { enabled: false } }),
);
write(
  "model.env",
  `ANTHROPIC_BASE_URL=${model}
ANTHROPIC_API_KEY=${apiKey}
INTRO_MODEL_URL=${model}/v1/chat/completions
`,
);

// A deploy key or deployment name in your shell must never turn this into a real deploy.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("CONVEX_")),
);

server.listen(MODEL_PORT, "127.0.0.1");
const log = `${dir}/stack.log`;
const output = openSync(log, "w");
// The build runs with the environment below, in case the app reads its Convex URL at build time.
const command = [
  `cd "${root}" && node_modules/.bin/vite build && cd "${dir}" &&`,
  `${convex} dev --codegen disable --typecheck disable --tail-logs always`,
  `--local-cloud-port ${CONVEX_PORT} --local-site-port ${Number(CONVEX_PORT) + 1}`,
  // Runs once the functions are live.
  `--start '${convex} env set --from-file model.env && exec node "${root}build"'`,
].join(" ");
spawn(command, {
  shell: true,
  stdio: ["ignore", output, output],
  env: {
    ...env,
    CONVEX_AGENT_MODE: "anonymous",
    PUBLIC_CONVEX_URL: `http://127.0.0.1:${CONVEX_PORT}`,
    HOST: "127.0.0.1",
    PORT: APP_PORT,
    ORIGIN: `http://127.0.0.1:${APP_PORT}`,
  },
}).on("exit", (code) => {
  if (!stopping) console.error(readFileSync(log, "utf8"));
  process.exit(code ?? 1);
});

// Ctrl-C and Playwright signal the whole process group. Convex stops its backend and the app
// on SIGINT, so outlive it rather than leave them running.
let stopping = false;
process.on("SIGINT", () => (stopping = true));
