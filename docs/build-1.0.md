# Round 3 build 1.0

Official published shop: https://voice-shopper-next-production.up.railway.app

Release tag `round-3-build-1.0`, commit `9bfbf24`. That tag stays where it is. The shop above follows `main`, so a later push can move the live shop ahead of the tag. The frozen build 1.0 snapshot is the tag.

Open it in Chrome and allow the microphone. No API key is required.

## What this build does

- English, Tamil, Hindi, Malayalam, Telugu, and Kannada. A regional sentence stays bilingual. A clear English ask is English only. A short yes or a quantity stays in the language already in use.
- The shelf is marked with a point. The next item is measured from the last place. This build does not draw the eight-section walking route.
- A yes subtracts that quantity from the catalog. Removing the line, or clearing the bill before payment, puts it back.
- Say pay to open Razorpay. The bill closes only after Razorpay confirms. The shop UPI code can still be scanned, and scanning it does not close the bill.
- `/admin/` edits the live catalog and the shop UPI ID. The floor does not link to the desk. Local login is `owner` / `owner` when those defaults are set.
- Gemini hears every turn first when a key is set. Grok is the fallback. A grocery this shop does not stock is named as not present. A reply the shop accepts is remembered for when the model is offline. With no key, the local catalog still answers.

## What to try

1. **vengayam**, then **2 kg**, then **yes** — onion is added and stock drops by 2 kg.
2. **papaya** — out of stock. No pin and no bill line.
3. **aam** by itself, while a bill is waiting, means yes. **aam kahan hai** is a Hindi product ask, not that yes.

## What changed from round 2

Round 2 kept the bill in the browser and left the shelf count alone. Build 1.0 makes a yes a real sale, and gives the store an owner desk.

| | Round 2 | Build 1.0 |
| --- | --- | --- |
| Languages | Tamil, Hindi, English, Malayalam | Those four, plus Telugu and Kannada |
| Map | The spoken aisle lights up | A point on the shelf. The next item is measured from the last place |
| Stock | A yes does not change the count | A yes subtracts. Removing the line puts it back |
| Pay | UPI code only | Say pay to open Razorpay. The UPI code can still be scanned |
| Owner | No desk | `/admin/` edits items and the shop UPI |
| Understanding | Local catalog. A model is optional | Gemini hears every turn first when a key is set. Grok is the fallback |

The floor is still the smaller plan. This build does not draw the eight-section walk.

## How this version is built

The voice page is still `resolve.js` plus the catalog. Around it, the shop is split so stock and login can be shared.

| Piece | What it adds |
| --- | --- |
| `services/catalog/server.js` | Live rows in `data/catalog.json`. `POST .../sale` subtracts stock under a file lock and writes a receipt. `POST .../return` puts that quantity back. |
| `services/auth/server.js` | Owner login. Passwords are scrypt hashes. The reply is an HS256 token signed with `JWT_SECRET`. |
| `services/gateway/server.js` | On `npm run stack`, port 3000 sends catalog calls one way, login another, and voice to the shopper process. Two catalog copies and two login copies share the files. |
| `public/admin/` | The owner page. The floor does not link to it. |
| `budget.js` | Caps Gemini, Grok, and neural speech so a flood cannot spend the keys. |
| `public/learned.js` | A reply the shop accepts is remembered for when the model is offline. |
| `public/route.js` | Places the shelf point and measures the next item from the last spot. One entrance. |
| `server.js` | Adds `POST /api/pay/verify`. The bill closes only when Razorpay’s signature matches. |

`node server.js` alone serves the floor, the sale routes, and `/admin/`. `npm run stack` is the same shop behind the gateway. With no API key, place, stock, price, and the bill still work.
