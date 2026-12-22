# LinkedIn gateway contract

> TOPIC: Hot-swappable LinkedIn layer: the contract (gateway, provider, adapter, real LinkedIn)
>
> WHY: Any service that answers these five calls can replace the simulator. The rest of the app doesn't change. The switch is `network()` in `provider.ts`.

`INTRO_PROVIDER=gateway` selects the HTTP adapter in Convex. The Slack simulator intentionally has no live credentials. Use an authenticated Convex client with a configured identity issuer. `INTRO_MEMBERS` maps each verified `tokenIdentifier` to `{workspace, employee, sales}`. Use one stable workspace per team and one identity per employee. The caller cannot pick a different workspace or use the simulator controls. Gateway sends default to off.

The adapter posts JSON to `INTRO_GATEWAY_URL` over HTTPS with `INTRO_GATEWAY_KEY` as a bearer token. The upstream service owns OAuth, LinkedIn permissions, enrichment and provider-specific limits. It must implement:

| Path | Request | Response |
| --- | --- | --- |
| `/connect` | `identity` | Stable, authorized `account` |
| `/connections` | `account`, optional `cursor` | `ids` of up to 50 connections, stable across senders; return `nextCursor` until the last page. This prototype rejects imports over 500 contacts per account. |
| `/enrich` | `account, ids` | `profiles` matching `person` in `schema.ts`, omitting `employee`, which Convex supplies |
| `/send` | `account, recipient, key, body` | `messageId` |
| `/lookup` | `account, recipient, key` | Same `messageId`, or `null` if absent |

Ranking uses these optional `/enrich` fields. A missing field scores zero: `lastContactDays`, `overlapMonths`, `facts.headcount`, `facts.industry`, and a `signal` sentence with its `signalKind` (`post`, `job` or `hiring`) and `signalDays`. Industry names must match `icp.ts`.

The gateway must persist the idempotency key and return the original receipt for repeats. If delivery is unknown, return an error from lookup. Convex retries lookup failures and only replays a missing send with the same key, at most three times. Unresolved attempts stay on hold. Do not enable `OUTREACH_ENABLED=true` with a service that cannot guarantee this.

Forward ordered inbound messages to the Convex HTTP action `POST /network/incoming` with a separate `INTRO_WEBHOOK_KEY` bearer token and `{account, recipient, messageId, body}`. Verify provider signatures upstream. Retry 503 responses. Use the prospect’s stable ID as `recipient` in both directions. The gateway contract tests use fictional data and no external network.
