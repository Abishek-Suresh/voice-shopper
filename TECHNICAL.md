# Voice Shopper — technical stack

Voice Shopper is a voice kiosk for a supermarket aisle. The shopper speaks. The browser turns that into text. A catalog-only policy engine answers with a place, a stock line, a quantity question, or a bill step. Prices, aisles, and stock are never invented.

This file describes the shop through Round 3 build 1.2, release tag `round-3-build-1.2`. Build 1.1 closed at tag `round-3-build-1.1-end`. The release tag `round-3-build-1.1` stays at `4cafc15`. Build 1.2 keeps the build 1.1 aisle names, puts brand packs under those categories, and stores the catalog in Postgres when `DATABASE_URL` is set. Each version also has its own note, including how that version is built and what changed:

| Version | Note |
| --- | --- |
| Round 2 | [docs/round-2.md](docs/round-2.md) |
| Round 3 build 1.0 | [docs/build-1.0.md](docs/build-1.0.md) |
| Round 3 build 1.1 | [docs/build-1.1.md](docs/build-1.1.md) |
| Round 3 build 1.2 | [docs/build-1.2.md](docs/build-1.2.md) |

## How the product evolved

The rule that never changed: the catalog is the only aisle, price, and stock. Speech does not invent a shelf.

| | Round 2 | Build 1.0 | Build 1.1 |
| --- | --- | --- | --- |
| Process | One Node server. The catalog is a file the page imports. | The same voice server, plus a catalog service, an owner login, and a gateway. | That split stays. The new work is the floor, the catalog, and the screen. |
| Map | The spoken aisle lights up. No route. | A point on the smaller plan. The next item is measured from the last place. | One floor: produce, dairy, sections A–H, four checkouts, two entrances. A route walks the gaps. |
| Catalog | 13 products. | The short demo list, now sold from `data/catalog.json`. | 95 products. Each new row has a bay and six language names. |
| Bill | A yes adds a line in the browser. Stock stays put. | A yes posts a sale and subtracts stock. A return puts it back. | Same sale and return. |
| Pay | A UPI code on the bill. | Razorpay, after the signature matches. The UPI code remains. | Same payment. |
| Owner | None. | `/admin/` for items and the shop UPI. | Sign in first. Items are grouped by category, including one the owner types. |
| Languages | Tamil, Hindi, English, Malayalam. | Those four, plus Telugu and Kannada. Gemini first, then Grok. | Same six. Roman Kannada mango and Hindi cheese resolve to the right product. |

Two processes can serve the latest pages.

- `node server.js` is the kiosk. It serves `public/`, the voice APIs, sale and return, and `/admin/`.
- `npm run stack` is the split used by the owner desk. A gateway on port 3000 fans out to two catalog replicas, two auth replicas, and one shopper process.

The catalog is the only source of aisle, price, and stock. Optional Gemini and Grok may rewrite a messy sentence into a catalog command. They do not choose the aisle.

## Stack

| Layer | What runs |
| --- | --- |
| Browser | `public/index.html`, `app.js`, `resolve.js`, `catalog.js`, `styles.css`. Web Speech API, or Wispr when `WISPR_API_KEY` is set. |
| Policy | `public/resolve.js`, imported by the page. Intents, language, variants, the bill, and the UPI link are decided here. |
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

The page keeps one session in `sessionStorage` under `voice-shopper-session`: language, open parent, item queue, bill lines, the pending quantity or bill-confirm step, the guided item, and `stand`, the last place on the floor. `map: "wide"` marks that `stand` belongs to this floor. An older two-column phone stand is dropped.

1. The mic hears text. In Auto the recognizer stays on `en-IN`, so Tamil, Hindi, Malayalam, Telugu, Kannada, and English can all arrive. An explicit ear button forces `ta-IN`, `hi-IN`, `ml-IN`, `te-IN`, `kn-IN`, or `en-IN`.
2. `languageOf` picks the reply language from script and from romanized cues. A clear English ask after a regional turn switches the reply to English only. A short yes or a quantity stays in the current regional language. `hearTone` adds a short lead for polite, urgent, or frustrated speech. Gemini may also send `command || language || tone`.
3. The page calls `POST /api/understand` only when the local catalog cannot answer. The server applies that same check again, so a direct call for a known product does not spend a key. A known product, a quantity, a yes, a bill, or a grocery this shop does not stock stays local. The server tries Gemini (`gemini-3.8-flash` unless `GEMINI_MODEL` is set), then Grok (`grok-4.7` unless `GROK_MODEL` is set). The prompt is the live catalog (name, aisle, price, stock, aliases) and the shop rules. The rewrite is one short command: a catalog alias, a quantity, yes or no, the bill, pay, `missing: guava`, or `not an item`. A phrase learned from that reply stays in this browser tab.
4. If that command resolves to a shop reply, it is kept. “Say the item again” is not kept. If Gemini returns nothing the shop can run, the page uses a remembered command when it has one, then repairs common mishearings and trial-runs `resolveUtterance`. The highest local score wins.
5. `resolveUtterance` matches aliases in the live catalog. A sellable hit with stock is queued. The shopper is told the section, the aisle, and the bay, then asked how much. A quantity above the live stock stays on that question. A yes adds one bill line with its own `lineId`. A no drops it. Out of stock stops before a place or a bill line. A real grocery that is not in the catalog is “not present in the shop.” Gibberish asks for an item name. “I’m at staples” returns a `here` spot and does not clear a pending quantity. “Start from the entrance” clears the last place. The store list is the roots that are sellable, or unsellable parents that still have a sellable descendant.
6. The page posts each new line to `POST /api/catalog/items/:id/sale` with that `lineId` and quantity. The catalog lock subtracts stock and writes a sale receipt. Repeating the same `lineId` does not subtract again. Not enough stock is 409 and the line is removed. A sale that reaches zero is spoken as out of stock. Removing a sold line, or clearing the bill before payment, posts `POST /api/catalog/items/:id/return` with the receipt id. A return without that receipt is rejected. Saying pay does not clear the bill and does not return stock.
7. The page paints the map, the bill, and the English line, saves the session, then speaks. `public/floor.js` draws one plan: Produce, Dairy, sections A–H, four checkouts, and a left and a right entrance. `routeTo` builds an axis-aligned walk in the gaps from `session.stand`, or from the entrance when there is no stand. `public/walk.js` moves the arrow about 22px per step. A real `devicemotion` step cancels the desktop replay. The pin sits on the bay. The next product is measured from where the arrow is. A phone uses the same coordinates and scrolls the plan sideways. Neural audio is `POST /api/speak`. A 429 or 503 falls back to `speechSynthesis`. When the owner has saved a UPI ID, the bill draws `upi://pay` for that ID and the total. A name that would make the code too long is left off the code; the ID still shows. That scan does not close the bill. Saying pay, or yes when the bill is ready, opens Razorpay. That needs `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Keys that start with `rzp_live_` charge a real account. Checkout opens the Razorpay modal. On success the page sends the order id, payment id, and signature to `POST /api/pay/verify`. The shop accepts the payment only when that signature matches, then shows the paid message and clears the bill. Closing the modal leaves the bill open.

Pending quantity and bill confirmation are cleared when the next sentence is a browse, a find, or help. That stops a word like Hindi “hain” from being treated as “yes” during a store-list question.

## Parents, brands, and variants

A row with `price: null` is not sellable. Children point at it with `parentId`. A child with its own price and a `variant` string is what can be billed.

Milk is the parent. Aavin is the only brand under it (`parentId: "milk"`, price null). Slim, standard, and toned are the sellable children of Aavin. Tomato has no brand. Country and Bangalore variety sit directly on tomato.

When the shopper names a parent whose only children are brands, and there is exactly one brand, the reply skips the brand and asks for that brand’s variants. `openParentId` becomes the brand id. The next word (“standard”, “slim”, “country”) selects the child. Several brands would be named first, then the chosen brand’s variants. Saying “paal” still opens Aavin, because the milk row is mapped onto that brand before the queue runs.

The owner form “Parent with variants” writes this tree in one save: the parent, an optional brand, then each variant’s price and stock. Deleting a parent deletes the brand and the variants under it.

The shop floor reloads `GET /api/catalog/items` and `GET /api/catalog/shop` every 15 seconds. A refresh that started before a sale finishes does not overwrite the newer stock. If the catalog service is down, the seed in `public/catalog.js` remains. The file also keeps `sales`: each open receipt, the quantity still returnable, and the line ids already returned. Closed receipts are trimmed. Owner item edits do not drop the shop UPI or the open receipts.

## Owner desk

`/admin/` is a separate page. The kiosk serves it, including `POST /api/auth/login` and owner catalog edits. Login checks scrypt hashes in `data/owners.json`. The first missing file is created from `ADMIN_USER` and `ADMIN_PASSWORD` (local default `owner` / `owner`). The response is an HS256 JWT signed with `JWT_SECRET`. On Railway those two values, plus `JWT_SECRET`, have to be set on the service or the form returns 503.

Catalog writes send `Authorization: Bearer …`. Both catalog replicas verify that token. They do not share a session table. `GET /api/catalog/items` and `GET /api/catalog/shop` are public so the kiosk can refresh. `PUT /api/catalog/shop` is owner-only and stores `{ upiId, payee }`. A UPI ID must look like `name@bank`. Sale and return do not need the owner token; the receipt is the lock. A write re-reads the file under a lock, changes it, and renames a temp file into place, so the two replicas do not clobber each other with a stale cache. Each replica also drops its cache when the file mtime changes. The floor does not link to `/admin/`.

## Gateway

`/api/catalog/*` goes to a catalog replica, with the `/api/catalog` prefix removed. `/api/auth/*` goes to an auth replica the same way. Any other `/api/*` goes to the shopper process. Pages and scripts are files under `public/`.

Each upstream is probed at `/health`. A finished successful response is not marked down if the socket later errors. A failed proxy marks that member down and returns 503. The body is not replayed. The next request uses a member that is still up.

nginx in `nginx.conf` is the same split: `catalog` and `auth` upstreams with `max_fails=2`, and `/api/` proxied to the shopper container.

## Deploy

The published shops are Round 2, Round 3 build 1.0, and build 1.1. Build 1.1 is https://voice-shopper-1-1-production.up.railway.app/ — [docs/build-1.1.md](docs/build-1.1.md).

| Link | Service | What it runs |
| --- | --- | --- |
| https://voice-shopper-production.up.railway.app | `voice-shopper` | Pinned to git tag `round-2`, commit `8261499`. Pushes to `main` do not deploy here. See [docs/round-2.md](docs/round-2.md). |
| https://voice-shopper-next-production.up.railway.app | `voice-shopper-next` | Official Round 3 build 1.0. Release tag `round-3-build-1.0` is commit `9bfbf24`. See [docs/build-1.0.md](docs/build-1.0.md). |
| https://voice-shopper-1-1-production.up.railway.app | `voice-shopper-1-1` | Round 3 build 1.1. See [docs/build-1.1.md](docs/build-1.1.md). |
| https://voice-shopper-1-2-production.up.railway.app | `voice-shopper-1-2` | Round 3 build 1.2. Release tag `round-3-build-1.2`. See [docs/build-1.2.md](docs/build-1.2.md). |

`Dockerfile` is the kiosk image: Node 22, Python, and `edge-tts`, then `node server.js` on port 3000. It also copies the catalog service so sale, return, and the shop UPI run in that one process. `Dockerfile.service` is the slim catalog and auth image. It does not install speech.

`Dockerfile` copies `budget.js` and `guard.js` next to `server.js`. The shopper process imports those files on startup. Local `node server.js` and `npm run stack` run from the repo root, where the same file already sits.

Round 3 build 1.0 is the official shop, tag `round-3-build-1.0` at `9bfbf24`, shop https://voice-shopper-next-production.up.railway.app. Round 2 stays at https://voice-shopper-production.up.railway.app on `8261499`. Build 1.1, tag `round-3-build-1.1`, is the larger floor, the bigger catalog, and the polished interface. Shop: https://voice-shopper-1-1-production.up.railway.app/. See [docs/build-1.1.md](docs/build-1.1.md).
