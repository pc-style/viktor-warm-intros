// TOPIC: API key leak check (secret scan, credentials, CI)
// WHY: Keeping the key in Convex is a rule people can forget. CI runs this on the code and on the
// built files.
// Fails when a credential, or code that looks one up, is somewhere it could leak.
// Reports only locations: CI logs on this repository are public.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const shapes: [string, RegExp][] = [
  [
    "an Anthropic or OpenAI key",
    /(?<![A-Za-z0-9])sk-(?:ant-[a-z]+\d\d-|[\w-]{20})/,
  ],
  // A deploy key can read every Convex environment variable.
  ["a Convex deploy key", /\b(?:prod|dev|preview|project):[\w:-]+\|eyJ\w/],
  ["a Slack token", /\b(?:xox[a-z]-|xapp-\d-)\w{8}/],
  ["a GitHub token", /\b(?:gh[oprsu]_\w{36}|github_pat_\w{20})/],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];
const keyName = "ANTHROPIC_API_KEY";
// Convex reads the key. Docs, tests and this file only name it.
const mayName =
  /^convex\/|\.md$|(?:^|\/)(?:test|tests|e2e)\/|^scripts\/scan-secrets\.ts$/;
const outputs = [".svelte-kit/output", "build", ".vercel/output"];

const git = (...args: string[]) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 2 ** 30 });

export function inspect(path: string, text: string, built = false) {
  const found = shapes
    .filter(([, shape]) => shape.test(text))
    .map(([name]) => `${path} contains ${name}`);
  // Source maps quote the original Convex source, which may name the key.
  if (built ? !path.endsWith(".map") : !mayName.test(path))
    if (text.includes(keyName))
      found.push(`${path} mentions ${keyName}, which belongs only in convex/`);
  if (!built && /(?:^|\/)\.env(?!\.example$)[^/]*$/.test(path))
    found.push(`${path} is an environment file that Git would publish`);
  return found;
}

// Everything Git tracks or would add.
export const scanRepo = () =>
  git("ls-files", "-z", "--cached", "--others", "--exclude-standard")
    .split("\0")
    .filter((path) => path && existsSync(path))
    .flatMap((path) => inspect(path, readFileSync(path, "latin1")));

// A key removed in a later commit is still public in the earlier one.
function scanCommits() {
  let base = "";
  try {
    base = git("rev-parse", "--verify", "--quiet", "origin/main").trim() + "..";
  } catch {
    // Without origin/main, check the whole history.
  }
  return git("log", "-p", "--format=commit %H%n%w(0,1,1)%B", `${base}HEAD`)
    .split(/^(?=commit [0-9a-f]{40}$)/m)
    .flatMap((commit) => {
      const added = commit.replace(/^-.*$/gm, "");
      return shapes
        .filter(([, shape]) => shape.test(added))
        .map(
          ([name]) =>
            `commit ${commit.slice(7, 19)} contains ${name}. Revoke it: deleting it in a later commit is not enough`,
        );
    });
}

function scanBuild() {
  const built = outputs.filter((path) => existsSync(path));
  if (!built.length) return ["No build output found. Run npm run build first"];
  return built.flatMap((root) =>
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => `${entry.parentPath}/${entry.name}`)
      .flatMap((path) => inspect(path, readFileSync(path, "latin1"), true)),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = [...scanRepo(), ...scanCommits(), ...scanBuild()];
  for (const problem of found) console.error(problem);
  if (found.length) process.exit(1);
  console.log("No credentials in the repository, new commits or build output.");
}
