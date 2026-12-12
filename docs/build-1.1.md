# Round 3 build 1.1

Improvements on build 1.0. The release tag `round-3-build-1.1` stays at `4cafc15`. The finished line of this build is tag `round-3-build-1.1-end`.

Live shop: https://voice-shopper-1-1-production.up.railway.app/

Build 1.2 starts after that checkpoint.

## Improvements from build 1.0

- **Bigger shop.** Build 1.0 marked a shelf with a point on the earlier plan. This build is a full grocery floor: Produce and Dairy across the top, sections A–H, four checkouts, and a left and a right entrance.
- **Multiple sections.** Each section has its own bays. A route walks the gaps from the door you name to that bay. On a phone the same plan slides sideways.
- **Larger catalog.** The short demo list is now a full shop: vegetables, fruits, leafy greens, dairy, ice cream, staples, packaged foods, drinks, snacks, personal care, home care, and household goods. Aisle, price, and stock still come only from the catalog.
- **Polished interface.** The floor and the owner desk use the café palette, a custom pointer, and quiet motion. The route draws in and the matching aisle lights. The owner signs in first. Until then the catalog stays hidden. After login, items are grouped by category, and the owner can add a category of their own.

Speech is still Tamil, Hindi, English, Malayalam, Telugu, and Kannada. A regional line stays bilingual. A clear English ask is English only.

## What to try

1. **where is the mango**, then **left entrance** — fruits, bay 4, and a route from the left door.
2. **guava** — not in this shop. No route.
3. Open `/admin/` and sign in. The grouped catalog appears only after login.

## What changed from build 1.0

Build 1.0 already sold stock, took payment, and had an owner desk. Build 1.1 is the store around that.

| | Build 1.0 | Build 1.1 |
| --- | --- | --- |
| Floor | A point on the smaller plan | Produce, dairy, sections A–H, four checkouts, left and right entrances |
| Walk | Distance from the last place | A route along the gaps, from the door you name to that bay |
| Catalog | The short demo list | 95 products, from vegetables through household goods |
| Owner desk | A flat item form | Items grouped by category. A new category can be typed in. The desk stays hidden until login |
| Screen | The working shop | Café colors, a custom pointer, a route that draws in |

Sale, return, Razorpay, and the six languages stay as they were in build 1.0. Speech still answers from the catalog. A missing grocery, such as guava, is named as not present.

## How this version is built

The process split from build 1.0 is unchanged: `node server.js` for the kiosk, or `npm run stack` for the gateway, two catalog copies, and two login copies. These files are what make the larger shop.

| Piece | What it adds |
| --- | --- |
| `public/floor.js` | One plan, 1040 by 640. Produce and dairy across the top. Sections A–H underneath. Bay 1 is the row nearer checkout. The left door and the right door are short bars at the bottom corners. |
| `public/route.js` | Re-exports that floor. The walk stays on the gaps and the south corridor. It does not cut through the counters. |
| `public/walk.js` | Moves the arrow along that route. A phone without motion replays the walk. |
| `public/catalog-floor.js` | The products added for the larger shop, each with a bay and names in Tamil, Hindi, Malayalam, Telugu, Kannada, and English. |
| `public/catalog.js` | The original rows, then the floor products. Tests and a fresh shop start from this seed. |
| `public/admin/admin.js` | Groups the list by category. “New category…” stores the name the owner types. |
| `public/styles.css` and `public/admin/admin.css` | The café colors, the pointer, and the quiet motion. Reduced motion turns the motion off. |

The shop asks “Left entrance or right entrance?” once, unless the shopper already names a door. “I’m at staples” moves the start. “Start from the entrance” puts it back at the door. Out of stock still draws no route.

`normalize` on a catalog save stores the category, so a group the owner picks is still there after a refresh. Login still needs `JWT_SECRET`. Until that sign-in, the UPI form and the item list stay hidden.

## End of build 1.1

Tag `round-3-build-1.1-end` is the checkpoint. It includes the larger floor, the 95-product catalog, the pentest limits, and the shop image that copies `guard.js`. The earlier release tag `round-3-build-1.1` is left at `4cafc15` and is not moved. Build 1.2 starts on the next commit after this checkpoint.
