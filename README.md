# Voice shopper

A voice-first supermarket helper for the Scaler × Wispr Flow “India Runs on Voice” hackathon. The customer speaks a grocery list in Tamil or Hindi. The app answers in that language, then repeats the same line in English, and shows the place, the stock, and the bill.

Staff still weigh loose items and take payment. The catalog is the source of truth for names, places, prices, and stock. The app does not invent an aisle or a price.

## What the customer hears

1. The place, when the item is in stock.
2. How much they need.
3. Whether to add it to the bill. It is added only after a yes.

A yes can be Tamil, Hindi, or English, including slang. “Billil serkavum” and “billil serthudunga” are the same yes. A no, such as venda or nahi, leaves the item off the bill.

If stock is zero, the app says the item is finished. It does not give the aisle, ask for a quantity, or add it to the bill. Papaya is the demo row with no stock.

## Run it

The app listens on port 3000 with no API key.

```bash
node server.js
```

Open http://127.0.0.1:3000/ in Chrome. Speech starts when the page opens. There is no talk button.

Or with Docker:

```bash
docker compose up --build
```

That publishes `3000:3000`. The image is Node only, so spoken replies fall back to the browser voice. Locally, `python3` with `edge-tts` plays Tamil (Pallavi), Hindi (Swara), and then English (Neerja).

## Optional Grok

Copy `.env.example` to `.env` and set `XAI_API_KEY` if you want Grok to read broken Tamil, Hindi, and English transcripts. The file is gitignored. Without the key, the catalog matcher still runs and the status line says the key is not set.

Grok only turns speech into an item, a quantity, or yes or no. Place, price, and stock stay in `public/catalog.js`.

## Checks

```bash
node test.mjs
```
