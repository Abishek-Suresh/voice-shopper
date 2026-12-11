# Voice Shopper — technical stack

Voice Shopper is a voice kiosk for a supermarket aisle. The shopper speaks. The browser turns that into text. A catalog-only policy engine answers with a place, a stock line, a quantity question, or a bill step. Prices, aisles, and stock are never invented.

Two processes can serve the same pages.

- `node server.js` is the kiosk. It serves `public/` and the voice APIs. It has no owner login.
- `npm run stack` is the split used by the owner desk. A gateway on port 3000 fans out to two catalog replicas, two auth replicas, and one shopper process.

The catalog is the only source of aisle, price, and stock. Optional Gemini and Grok may rewrite a messy sentence into a catalog command. They do not choose the aisle.

## Stack

| Layer | What runs |
| --- | --- |
| Browser | `public/index.html`, `app.js`, `resolve.js`, `catalog.js`, `styles.css`. Web Speech API, or Wispr when `WISPR_API_KEY` is set. |
| Policy | `public/resolve.js`, imported by the page. Intents, language, variants, bill, and UPI amount are decided here. |
| Kiosk API | `server.js`. `GET /health`, `GET /api/status`, `POST /api/understand`, `POST /api/transcribe`, `POST /api/speak`. Static files from `public/`. |
| Assist budget | `budget.js` and `data/budget.json`. Caps Gemini, Grok, and neural speech per shopper. |
| Speech | `edge-tts` via `python3` for neural mp3. If that fails or the budget is spent, the browser voice speaks. |
| Owner desk | `public/admin/`. Login, then parent / brand / variant edits. |
| Gateway | `services/gateway/server.js` locally, nginx in Docker. Health-checked pools. |
| Catalog | `services/catalog/server.js`, two copies. REST over `data/catalog.json`. |
| Auth | `services/auth/server.js`, two copies. scrypt passwords, HS256 JWT. |
| Data | `data/catalog.json`, `data/owners.json`, `data/budget.json`. Temp file, then rename. `data/` is gitignored. |

Node is ESM (`"type": "module"`). There is no web framework. HTTP is `node:http`.

## How the pieces sit

```mermaid
flowchart LR
  shopper[Shopper browser]
  owner[Owner browser]
  gateway[Gateway :3000]
  catalogA[Catalog A]
  catalogB[Catalog B]
  authA[Auth A]
  authB[Auth B]
  voice[Shopper process]
  file[(catalog.json and owners.json)]
  llm[Gemini then Grok]
  tts[edge-tts]

  shopper --> gateway
  owner --> gateway
  gateway --> catalogA
  gateway --> catalogB
  gateway --> authA
  gateway --> authB
  gateway --> voice
  catalogA --> file
  catalogB --> file
  authA --> file
  authB --> file
  voice --> llm
  voice --> tts
```

Local ports from `scripts/stack.mjs`:

| Process | Port |
| --- | --- |
| Gateway | 3000 |
| Catalog A / B | 4101 / 4102 |
| Auth A / B | 4201 / 4202 |
| Shopper (`server.js`) | 4301 |

Docker Compose uses the same roles. nginx listens on 3000. Catalog and auth containers share a volume each. Both catalog containers use port 4101 inside their own network namespace. Both auth containers use 4201 the same way.

## What a shopper utterance does

The page keeps one session in `sessionStorage` under `voice-shopper-session`: language, open parent, item queue, bill lines, and the pending quantity or bill-confirm step.

1. The mic hears text. In Auto the recognizer stays on `en-IN`, so Tamil, Hindi, Malayalam, Telugu, Kannada, and English can all arrive. An explicit ear button forces `ta-IN`, `hi-IN`, `ml-IN`, `te-IN`, `kn-IN`, or `en-IN`.
2. `languageOf` picks the reply language from script and from romanized cues. A clear English ask after a regional turn switches the reply to English only. A short yes or a quantity stays in the current regional language.
3. The page repairs common mishearings, then trial-runs `resolveUtterance` on each candidate without keeping the trial. The highest score wins.
4. If that score is weak and `/api/status` says assist is configured, the page calls `POST /api/understand`. The server tries Gemini (`gemini-3.8-flash` unless `GEMINI_MODEL` is set), then Grok (`grok-4.7` unless `GROK_MODEL` is set). The rewrite is only a shorter catalog command. The page runs `resolveUtterance` again and keeps the rewrite only when its score is at least as good.
5. `resolveUtterance` matches aliases in the live catalog. A sellable hit with stock is queued. The shopper is told the section, aisle, side, and position, then asked how much. A yes adds the line and updates the UPI amount. A no drops it. Out of stock stops before a place or a bill line. An unknown name is refused. The store list is the roots that are sellable, or unsellable parents that still have a sellable descendant.
6. The page paints the map, the bill, and the English line, saves the session, then speaks. Neural audio is `POST /api/speak`. A 429 or 503 falls back to `speechSynthesis`.

Pending quantity and bill confirmation are cleared when the next sentence is a browse, a find, or help. That stops a word like Hindi “hain” from being treated as “yes” during a store-list question.

## Parents, brands, and variants

A row with `price: null` is not sellable. Children point at it with `parentId`. A child with its own price and a `variant` string is what can be billed.

Milk is the parent. Aavin is the only brand under it (`parentId: "milk"`, price null). Slim, standard, and toned are the sellable children of Aavin. Tomato has no brand. Country and Bangalore variety sit directly on tomato.

When the shopper names a parent whose only children are brands, and there is exactly one brand, the reply skips the brand and asks for that brand’s variants. `openParentId` becomes the brand id. The next word (“standard”, “slim”, “country”) selects the child. Several brands would be named first, then the chosen brand’s variants. Saying “paal” still opens Aavin, because the milk row is mapped onto that brand before the queue runs.

The owner form “Parent with variants” writes this tree in one save: the parent, an optional brand, then each variant’s price and stock. Deleting a parent deletes the brand and the variants under it.

The shop floor reloads `GET /api/catalog/items` every 15 seconds and splices that list into the array `resolve.js` already searches. If the catalog service is down, the seed in `public/catalog.js` remains.

## Owner desk

`/admin/` is a separate page. `POST /api/auth/login` checks scrypt hashes in `data/owners.json`. The first missing file is created from `ADMIN_USER` and `ADMIN_PASSWORD` (local default `owner` / `owner`). The response is an HS256 JWT signed with `JWT_SECRET`.

Catalog writes send `Authorization: Bearer …`. Both catalog replicas verify that token. They do not share a session table. `GET /api/catalog/items` is public so the kiosk can refresh. A write re-reads the file under a lock, changes it, and renames a temp file into place, so the two replicas do not clobber each other with a stale cache. Each replica also drops its cache when the file mtime changes.

## Gateway

`/api/catalog/*` goes to a catalog replica, with the `/api/catalog` prefix removed. `/api/auth/*` goes to an auth replica the same way. Any other `/api/*` goes to the shopper process. Pages and scripts are files under `public/`.

Each upstream is probed at `/health`. A finished successful response is not marked down if the socket later errors. A failed proxy marks that member down and returns 503. The body is not replayed. The next request uses a member that is still up.

nginx in `nginx.conf` is the same split: `catalog` and `auth` upstreams with `max_fails=2`, and `/api/` proxied to the shopper container.

## Deploy

Two Railway services share the GitHub repo `Abishek-Suresh/voice-shopper`.

| Link | Service | What it runs |
| --- | --- | --- |
| https://voice-shopper-production.up.railway.app | `voice-shopper` | Pinned to git tag `round-2`, commit `8261499`. Pushes to `main` do not deploy here. |
| https://voice-shopper-next-production.up.railway.app | `voice-shopper-next` | Follows `main`. |

`Dockerfile` is the kiosk image: Node 22, Python, and `edge-tts`, then `node server.js` on port 3000. `Dockerfile.service` is the slim catalog and auth image. It does not install speech.

`server.js` imports `budget.js`. A shopper image has to contain that file next to `server.js`. The current `Dockerfile` copies `package.json`, `server.js`, and `public/` only, so a container built from that file exits with `ERR_MODULE_NOT_FOUND` for `budget.js` until the copy line includes it. Local `node server.js` and `npm run stack` run from the repo root, where `budget.js` is present.

To put the new link back on the round-2 shop floor, deploy commit `8261499` (tag `round-2`) on `voice-shopper-next`. The production URL is already that commit.
