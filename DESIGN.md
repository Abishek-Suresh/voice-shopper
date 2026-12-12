# Voice Shopper design

This is the design the running app follows. The catalog is the only source of aisle, price, and stock, and it is shared by every browser on this shop. The shopper's trip lives in the browser. A model may rewrite a messy line into a catalog command, and it may not invent a product.

## Pieces

| Piece | Owns | Does not own |
| --- | --- | --- |
| `public/catalog.js` | Names, aliases, price, stock, section, aisle, bay | The conversation |
| `public/floor.js` | The one floor plan and the walk from the last spot to a bay | Prices and stock |
| `public/walk.js` | Step length and the arrow pose along that walk | Which product was asked for |
| `public/resolve.js` | Language, intent, quantity, confirm, bill | The microphone, the network, API keys |
| `public/app.js` | Listening, the screen, when to ask for a rewrite, the saved trip | Prices and aisles |
| `server.js` | Gemini, Grok, Wispr, neural speech, Razorpay orders | The bill lines |
| `budget.js` | How many paid calls and speech clips are left | What the shopper meant |

## Principles

**One set of facts.** Every place, price, stock line, and bill total is read from a catalog row. Gemini and Grok are asked to return one short command. The client runs that command through `resolveUtterance` and keeps it when the shop understands it.

**A turn the catalog already understands does not call Gemini.** A messy or unknown line still asks Gemini first when a key is set. If that command resolves to a shop reply, it is the reply. Browse, find, stock, quantity, and bill still work with an empty `.env`. If Gemini fails, Grok is tried. If both fail, the model returns nothing the shop can run, or the budget is spent, the local answer stands.

**A bill line needs a yes, and that yes is the sale.** Naming an item asks for a quantity, then asks for confirmation. Out-of-stock items get no aisle, no quantity, and no bill line. A quantity larger than the stock on hand is refused, and the shopper is told what is left. Saying yes posts one sale for that line. The catalog file lock subtracts the kilograms or the packs. A second browser that asks for the same last unit is refused. Saying yes again after the line is added does not add it a second time. Removing the line, or clearing the bill before payment, posts a return against that same sale. A sale the server refused is dropped and is not returned later.

**Payment closes the sale only after Razorpay confirms it.** Saying pay, or yes when the bill is ready and nothing else is waiting, opens the checkout on the shop page. The shop checks Razorpay’s signature, then shows that the bill is paid and clears it without returning stock. The shop UPI code is a scan of the owner’s ID. It does not close the bill.

**The trip stays in the browser.** Language, the open question, the queue, the bill, and the last place on the floor are saved in `sessionStorage` for this tab. A refresh keeps the bill and that place. The server stores none of that, so a restart cannot corrupt a shopper's trip. Closing the tab starts a new trip.

**One floor, on every screen.** This plan is Padi Saravana Stores’ 5th floor: vegetables and fruits, eatable items, provisions, branded cosmetics, and fancy items. The same bays sit across the top and in sections A–H, then four billing counters and a left and a right entrance. Each in-stock catalog item has its own bay on that plan. The route stays in the gaps between sections. The arrow follows steps from the phone, or a short replay when the device has no motion. A phone slides this same plan sideways. The sections are not stacked into a second map. “I’m at staples” moves the start to that section. “Start from the entrance” puts it back at the door. Out of stock draws no route. The spoken place is still the catalog row, not a guess from the drawing. Category names on the cards are signs. They are not extra products.

**Keys stay on the server.** The browser receives `/api/status`, which says whether assist is ready. It never receives `GEMINI_API_KEY`, `XAI_API_KEY`, or the remaining budget.

**A flood cannot drain the keys.** The counts are saved in `data/budget.json` on this server, so a restart keeps the same day. They still reset at UTC midnight. One running server owns the file.

| Limit | Default | After the cap |
| --- | --- | --- |
| Assist calls, one address, 10 minutes | 8 | Local catalog |
| Assist calls, one address, one day | 24 | Local catalog |
| Gemini calls, whole app, one day | 16 | Skip Gemini, try Grok |
| Grok calls, whole app, one day | 40 | Local catalog |
| Neural speech clips, one address, 10 minutes | 40 | Browser voice |
| Neural speech clips, one address, one day | 200 | Browser voice |

The server logs a line when a cap is hit. A sale or a return needs this browser's shop cookie, and one sale can move at most 30 units. A receipt can be returned only by the browser that bought it.

**Speech degrades.** `/api/speak` asks the server for a neural voice. A failure, or a speech-budget refusal, makes the page speak with the browser voice. Shopping does not stop.

**Wispr is optional.** The code can send audio to Wispr Flow. It does that only when `WISPR_API_KEY` is set. Without it, Chrome listens.

**What this design does not do.** There is no shopper account. The catalog is a locked file, not a database. A UPI scan does not notify the kiosk. Saying pay opens Razorpay. The bill closes only after Razorpay confirms the signature. Gemini does not invent an aisle, a price, or a stock count.

## Request path

1. The browser hears a line and notes its language and tone.
2. Every turn calls `/api/understand` before the local hear. A rewrite that resolves to a shop reply is kept. “Say the item again” is thrown away.
3. If Gemini returns nothing, a remembered command is tried, then the local hear. `resolveUtterance` returns what to say, in the shopper's language and in English.
4. The screen, the walk to that bay, and the bill update from the catalog result.
5. The session is saved in the tab.
6. The reply is spoken, neural voice first.

## Run

```bash
node test.mjs
node server.js
```

Open http://127.0.0.1:3000/ in Chrome and allow the microphone. No API key is required for the shopping flow.
