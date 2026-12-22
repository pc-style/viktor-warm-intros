# Security

Found a problem? Open an issue that says so without the details, and we'll reply with a private channel.

## Where the Anthropic key lives

`ANTHROPIC_API_KEY` exists only as an environment variable on the Convex deployment. `npx convex env set ANTHROPIC_API_KEY` asks for the value, so it stays out of your shell history.

Never add it to Vercel, GitHub Actions or a `VITE_` or `PUBLIC_` variable. Treat a Convex deploy key as equally sensitive, because it can read the Convex environment. Give the Anthropic key its own workspace with a monthly spend limit, so a leak has a ceiling.

If a key leaks, revoke it in the Anthropic console first, then set a new one in Convex. Deleting it from Git is not enough: this repository is public.

## What the checks catch

`npm run scan` fails when a repository file, a commit that is not on `main` yet, or a build output contains something shaped like an Anthropic, OpenAI, Convex, Slack or GitHub credential or a private key. It also fails when `ANTHROPIC_API_KEY` is named outside `convex/`, docs and tests. It prints locations, never values. Run `npm run build` first. Every pull request runs it on both builds, and `npm test` runs the repository part.

It recognizes known shapes, so it misses an encoded key or one from another provider.

## What the browser and logs see

Unexpected errors reach the browser as "Internal Error". Production server logs record the method, route, error type and Convex request ID, because Convex messages can quote a visitor's text and workspace token. Look up the request ID in the Convex dashboard for the full error.

Pages allow scripts, images and requests from their own origin only, and no other site can frame them. The policy is in `vite.config.ts` and the other headers are in `src/hooks.server.ts`. A static sandbox deployment has no server, so it gets only the policy, as a `<meta>` tag, without the framing rule.

## Prompt injection

Assume a visitor can make the model say anything. These limits hold in code even then:

- Visitor text goes only in user messages, never in the system prompt.
- The model has no tools. It returns JSON that must match a schema, and a person confirms every action it suggests.
- `convex/guard.ts` rejects any output with a link, bare domain, email or IP address other than Sam's booking link, or that recites 20 words in a row from the system prompt.
- Rejected output is never shown. Chat says the model is unavailable, and drafts fall back to templates.
- The model reads only the visitor's own demo workspace, which holds fictional people.

The guard cannot stop a paraphrased or translated prompt, or a link spelled out in words. The prompts are public in this repository, so never put a secret in one.

New model calls must go through `generateJSON` in `convex/model.ts`, which applies the guard.
