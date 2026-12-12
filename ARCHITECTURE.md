# Store architecture

The shop floor stays a voice kiosk. Catalog edits live on a separate owner desk. The pieces below follow the production shape in [System Design Course – APIs, Databases, Caching, CDNs, Load Balancing & Production Infra](https://www.youtube.com/watch?v=C842vFY5kRo): stateless HTTP, a data tier that is not inside the web process, and a load balancer that stops sending work to a dead instance.

## Services

| Service | Copies | What it owns |
| --- | --- | --- |
| Gateway | 1 in local Node, nginx in Docker | Public HTTP on port 3000. Shop floor, `/admin/`, and `/api/*`. |
| Catalog | 2 | `GET/POST/PUT/DELETE /items` and `GET /health`. |
| Auth | 2 | `POST /login`, `GET /me`, `GET /health`. |
| Shopper | 1 | `/api/understand`, `/api/speak`, `/api/transcribe`, `/api/status`, and `GET /health`. |

`node server.js` is still the voice kiosk by itself. It does not expose owner login. `npm run stack` starts the split and prints the local owner password.

## How a request moves

```
browser
  → gateway (health-checked pool)
      → catalog 4101 or 4102
      → auth 4201 or 4202
      → shopper 4301 for voice
```

Catalog and auth are REST and stateless. The owner desk sends `Authorization: Bearer <jwt>`. Each catalog replica checks that token with the shared `JWT_SECRET`. Login does not need a session table, so a second auth process can verify the same token after the first one dies.

Owner writes (`POST`, `PUT`, `DELETE` on items, and `PUT /shop`) require that token. `GET /api/catalog/items` and `GET /api/catalog/shop` are public so the shop floor can refresh aisles, prices, stock, and the UPI ID. `POST /items/:id/sale` and `POST /items/:id/return` are public because the customer confirms by voice. A sale needs a positive quantity of at most 1000 and a sellable row. The same `lineId` does not subtract twice. A return needs the sale id and only restores what that receipt still has open. The page still has `public/catalog.js` in memory if the catalog service does not answer.

## Data tier

Both catalog replicas read and write one file, `data/catalog.json` (or `CATALOG_FILE`). The file holds `items`, `sales`, and `shop`. Both auth replicas share `data/owners.json`. A write goes to a temp file and is renamed into place. Each catalog process keeps a two-second memory cache of the item rows and drops it on its own write. Sale, return, and the shop UPI read the file under the same lock, so one of those writes cannot erase the others. If a read fails after a good copy was loaded, that replica serves the last good copy instead of inventing rows.

Passwords are stored as scrypt hashes. The first login creates the owner from `ADMIN_USER` and `ADMIN_PASSWORD` when the owners file is missing. `JWT_SECRET` must match on every catalog and auth replica.

This file store is the shared data tier when `DATABASE_URL` is unset, which is how a laptop and the tests run. Set `DATABASE_URL` and the same catalog, sales, shop profile, and owners move into Postgres. Items are indexed by id, parent, section, and aisle. Aliases are indexed so a brand name such as Pepsi resolves to its category row without scanning a JSON file. The shop floor does not change. `docker compose` starts that database. A host without `DATABASE_URL` keeps the JSON files.

## What is no longer a single process

- Killing one catalog replica: the gateway marks it down after a failed health check or a failed request, and the next read or write goes to the other replica. Both see the same file.
- Killing one auth replica: the other replica still issues tokens, and catalog replicas still verify tokens they already hold.
- Gateway down: that front door is still one process locally. Docker uses nginx with the same two upstreams. Run a second gateway only when a host load balancer is in front of both.

Voice assist and the speech budget still live in the shopper process. That process is not on the owner-edit path. Cloning it does not fix the budget file; the catalog split is the part the owner desk needs.

## Owner desk

`/admin/` is a separate page. The floor does not link to it. The owner logs in, then adds an item, edits aisle, price, or stock, deletes a row, or saves the shop UPI ID and the name on the payment. The shop floor polls `GET /api/catalog/items` and `GET /api/catalog/shop` every 15 seconds and replaces the in-memory list the voice matcher already uses. A confirmed yes moves stock immediately in that tab. Other tabs catch up on the poll.

Local default when those env vars are unset: username `owner`, password `owner`. Set both, plus `JWT_SECRET`, before any shared deployment.
