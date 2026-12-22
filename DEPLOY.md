# Deploy

The browser only talks to Vercel. The `/demo` server route calls Convex, and only Convex calls Anthropic.

The build picks the mode. With `PUBLIC_CONVEX_URL` set, the site uses that Convex deployment. Without it, the workflow runs offline in each visitor’s browser with template drafts and no AI. A hosted site also switches a tab to offline mode when Convex returns an error or takes longer than 5 seconds as the page first loads. A malformed URL fails the build, so Vercel keeps serving the previous deployment.

## Where each variable goes

| Variable            | Set it in               | Purpose                                                                                           |
| ------------------- | ----------------------- | ------------------------------------------------------------------------------------------------- |
| `PUBLIC_CONVEX_URL` | Vercel, Production only | `https://basic-caribou-365.convex.cloud`. Previews without it stay offline and can’t spend money. |
| Anti-bot settings   | Vercel                  | List them with `git grep 'process\.env' src`.                                                     |
| `ANTHROPIC_API_KEY` | Convex                  | Turns on generated text. **Never add it to Vercel.**                                              |
| `MODEL_ENABLED`     | Convex                  | Set to `false` to stop every model call.                                                          |
| `OUTREACH_ENABLED`  | Convex                  | Set to `false` to stop every send.                                                                |
| `ADMIN_PASSWORD`    | Convex                  | Opens `/admin`. Use at least 16 characters, or the page stays closed. **Never add it to Vercel.** |
| Usage limits        | Convex                  | List them with `git grep 'process\.env' convex`.                                                  |

Leave `INTRO_PROVIDER` unset so LinkedIn stays simulated. The Convex URL isn’t a secret, and anyone who learns it can call the public functions directly. Enforce spending limits in Convex, not only in Vercel.

## Deploy Convex

Convex hosts the backend in team `pc-style`, project `viktor-demo`, production deployment `basic-caribou-365` (US East). Vercel runs the server route next to it, in `iad1`.

In the Convex dashboard, open that deployment’s settings and generate a deploy key that can deploy and edit environment variables. Create two files in an editor, so no secret lands in your shell history. Keep these exact names: Git ignores them, and `vercel deploy` skips `.env.*.local` files but would upload `.env.convex`.

`.env.deploy.local`

```sh
CONVEX_DEPLOY_KEY=prod:basic-caribou-365|…
```

`.env.convex.local`

```sh
ANTHROPIC_API_KEY=…
ADMIN_PASSWORD=…
MODEL_ENABLED=true
```

Then set the variables and deploy:

```sh
chmod 600 .env.deploy.local .env.convex.local
node --env-file=.env.deploy.local node_modules/convex/bin/main.js env set --force --from-file .env.convex.local
npx convex deploy --env-file .env.deploy.local
```

Neither command prints a value. Don’t `source .env.deploy.local`: deploy keys contain `|`, so the shell would run part of the key and print it in the error. To check what is set, list names only, because a plain `env list` prints values:

```sh
node --env-file=.env.deploy.local node_modules/convex/bin/main.js env list --names-only
```

Save the admin password somewhere safe, then delete `.env.convex.local`. To rotate the Anthropic key, recreate the file and run `env set` again. No redeploy is needed.

## Deploy Vercel

Pushing to GitHub doesn’t deploy the site. From an up-to-date `main`, give Vercel the URL `https://basic-caribou-365.convex.cloud` and deploy:

```sh
npx vercel link
npx vercel env add PUBLIC_CONVEX_URL --environment production --no-sensitive
npx vercel deploy --prod
```

Don’t use `vercel redeploy` for the first hosted release. It rebuilds the source of the old static site. For later releases, run `npx vercel deploy --prod` again. When a change touches `convex/`, run `npx convex deploy --env-file .env.deploy.local` first.

## Watch the daily call limit

Convex warns at 15,000 function calls a day and **shuts the deployment off at 30,000** until midnight UTC. While it is off, new visitors get offline mode, and reloading the page tries Convex again. A tab that already connected shows “Couldn’t refresh. Retrying…” until Convex returns, so its referrals aren’t lost.

Each visible tab polls every 1.2 seconds, which is about 3,000 calls an hour, even before the visitor connects. Ten hours of open tabs in one day reach the shutoff. To recover the same day, raise the limit in the Convex dashboard or go back to offline.

## Go back to offline

```sh
npx vercel env rm PUBLIC_CONVEX_URL --environment production
npx vercel deploy --prod
```

## Try both modes locally

Offline:

```sh
PUBLIC_CONVEX_URL= npm run build && npm start
```

Against a local Convex backend, which writes its URL to `.env.local`:

```sh
npm run backend   # keep this running in another terminal
npm run build && npm start
```

`npm run dev` follows the same rule. If it is already running when `npm run backend` first writes `.env.local`, it restarts and may move to another port.
