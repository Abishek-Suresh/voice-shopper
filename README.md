# Voice shopper

## About

Voice shopper is a voice-first helper for a large supermarket. A customer speaks a grocery list in Tamil or Hindi, and the app answers in that language, then repeats the same line in English.

It is built for shoppers who will not type, including a Tamil or Hindi speaker in a store where the staff may not share their language. Staff still weigh loose items and take payment. The app tells the customer where to go before they walk the aisle, and it keeps a bill they can check at the counter.

The catalog is the source of truth for names, places, prices, and stock. The app does not invent an aisle or a price. It starts and runs with no API key.

## Core functionality

- **Listening.** Speech recognition starts when the page opens and resumes after every reply. There is no talk button.
- **Language.** The customer can speak Tamil or Hindi, including a mix with English. Replies are spoken and shown in that language, with English underneath.
- **Place.** For an item that is in stock, the app says the section, aisle, side, and position from the catalog.
- **Stock.** If the item is finished, the app says so. It does not give a place, ask for a quantity, or add it to the bill.
- **Quantity.** After a place is given, the app asks how much the customer needs.
- **Bill.** The app then asks whether to add the item. It adds the line only after a yes. A no leaves it off. The running total stays on screen.
- **Variants.** Milk and tomato ask which kind the customer wants before giving a place.
- **Several items.** A spoken list is handled one item at a time.
- **Optional understanding.** With an `XAI_API_KEY` in `.env`, Grok turns a messy transcript into an item, a quantity, or yes or no. Place, price, and stock still come from the catalog. Without the key, the catalog matcher is used and the page says the key is not set.

## Run it

```bash
node server.js
```

Open http://127.0.0.1:3000/ in Chrome.

Or with Docker, which publishes port 3000:

```bash
docker compose up --build
```

The Docker image is Node only, so spoken replies use the browser voice. Locally, `python3` with `edge-tts` plays the regional line and then the English line.

Copy `.env.example` to `.env` only if you want the optional Grok key. `.env` is not committed.

```bash
node test.mjs
```
