# Round 2

Pinned shop: https://voice-shopper-production.up.railway.app

Git tag `round-2`, commit `8261499`. That Railway service stays on this commit. Pushes to `main` do not deploy here.

Open it in Chrome and allow the microphone. No API key is required.

## What this build does

- The customer speaks in English, Tamil, Hindi, or Malayalam. A regional line is shown with English underneath.
- The spoken aisle lights up on the earlier floor plan. There is no walking route and no left or right entrance.
- A yes adds the line to the bill. The catalog stock count stays as it was.
- The bill shows a UPI code for the total. There is no Razorpay checkout.
- The floor is the whole shop. There is no owner desk.
- The local catalog answers. Gemini or Grok is optional for a free-form line.

## What to try

1. **vengayam** — onion, then a quantity, then yes. Stock does not drop.
2. **papaya** — out of stock. No aisle and no bill line.
3. **paal** — asks which milk.

## How this version is built

One Node process, `server.js`, serves the page and three voice routes: `/api/understand`, `/api/transcribe`, and `/api/speak`. There is no separate catalog service, no owner login, and no gateway.

| Piece | Role in round 2 |
| --- | --- |
| `public/resolve.js` | Turns speech into a place, a quantity question, or a bill line. Aisle, price, and stock come only from the catalog. |
| `public/catalog.js` | The whole shop: 13 products, with Tamil, Hindi, Malayalam, and English names. |
| `public/app.js` | Listens with Chrome speech, or Wispr when a key is set. Lights the spoken aisle. Draws the UPI code. |
| `server.js` | Optional Gemini or Grok rewrite. If no key is set, the catalog still answers. |

A yes writes a line on the bill in this browser. It does not call a sale route, so the catalog count stays as it was. The bill’s UPI code is drawn in the page. There is no Razorpay check and no `/admin/`.

This is the base. Later builds keep the same rule: the catalog is the only aisle, price, and stock.
