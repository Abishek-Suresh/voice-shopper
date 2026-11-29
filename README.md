# Voice shopper - A prototype built for Scalar x Wispr Hackathon - India runs on Voice

## Overview

Voice Shopper is a voice-first shopping assistant designed for large supermarkets and retail stores. It enables customers to interact with the application using natural speech to communicate their grocery shopping requirements.

The application connects to a backend product catalog, which acts as the single source of truth for product information, stock availability, pricing, and exact in-store locations, including sections and aisles.

Customers can communicate in English, Tamil, or Hindi, including mixed-language conversations. English speech gets an English-only reply. Tamil or Hindi speech gets that regional language through both voice and on-screen text, with the English translation underneath. After a regional language is used once, later English-only answers still stay bilingual.

Based on the customer's requests and confirmations, selected products are added to the shopping bill, and the running total is updated on the screen. A store map highlights the spoken aisle, and a UPI code appears for the bill total.

It starts and runs with no API key. Understanding, intents, and messy-speech recovery run locally, so a judge clone behaves the same as a developer machine. The UI shows whether an optional Grok key is set.

## Core functionality

- **Automatic Voice Recognition** : Speech recognition starts automatically when the application opens and resumes listening after every assistant response. No manual microphone or talk button is required.
- **Multilingual Communication** : Supports English, Tamil, and Hindi, including mixed-language conversations. Regional replies stay bilingual after Tamil or Hindi is used.
- **Product Location Tracking** : When a requested product is in stock, the assistant provides its exact location using catalog information, including the store section, aisle, side, and position. The store map highlights that aisle.
- **Store Browse** : Customers can ask what else is in the store and get a short catalog summary.
- **Real-Time Stock Availability** : If a product is out of stock, the assistant informs the customer accordingly. It does not provide a location, request a quantity, or add the unavailable product to the bill.
- **Quantity Selection** : After providing the product location, the assistant asks the customer how much of the item they would like to purchase.
- **Shopping Bill Management** : The assistant asks for confirmation before adding a product to the bill. An item is added only when the customer explicitly responds with yes, including mangled Tamil or Hindi confirms. If the customer declines, the item is excluded. The running bill total remains visible and updates as items are added.
- **Payment** : The bill shows a UPI code for the total so the customer can scan to pay.
- **Product Variants** : For products with multiple varieties, such as milk and tomatoes, the assistant asks the customer to specify their preferred variant before providing its location.
- **Multiple Product Handling** : Customers can communicate their entire grocery list in a single interaction. The application processes each item sequentially, handling product availability, location, quantity, and bill confirmation individually.
- **Local Intent Understanding** : Browse, find, price, stock, bill, pay, help, greet, and cancel intents are handled locally from the catalog. No secret key is required for this intelligence. The UI still reports whether an optional Grok key is present.

## Live link

**https://voice-shopper-production.up.railway.app/**

Open the link in Chrome and allow the microphone. No API key is required on the host.

## Example conversation path

Use Chrome. Allow the mic. Wait until the status says **Listening**. Speak naturally; there is no talk button.

### Path A — Tamil item to bill (about 60 seconds)

1. Say: **vengayam**  
   Expect: onion place in Tamil + English, aisle 1 highlighted, then “how much?”
2. Say: **2 kg**  
   Expect: confirm add to bill (still bilingual).
3. Say: **billil serthudunga** (or **yes**)  
   Expect: item added, bill total updates, UPI code appears.
4. Say: **what else do you have in store**  
   Expect: short catalog summary (not “say the item again”).

### Path B — Hindi item to bill (about 60 seconds)

1. Say: **pyaaz kahan hai**  
   Expect: onion place in Hindi + English, aisle 1 highlighted, then “kitna?” / how much.
2. Say: **do kilo** or **2 kg**  
   Expect: confirm add to bill (still bilingual).
3. Say: **haan, kripya ise bill mein jod den** (or **han**)  
   Expect: item added, bill total updates, UPI code appears.
4. Say: **kya kya hai store mein** or **what else do you have**  
   Expect: short catalog summary.

### Path C — Out of stock

1. Say: **I cannot find papaya** or **papita kahan hai**  
   Expect: out of stock. No aisle, no quantity, no bill add.

### Path D — Milk variants

1. Say: **paal** or **doodh**  
   Expect: asks which variant (standard / toned / slim). Hindi **doodh** keeps Hindi replies.
2. Say: **standard**  
   Expect: place for Aavin standard, then quantity → confirm → bill.

### Path E — Unknown item

1. Say: **where is the mango** or **aam kahan hai**  
   Expect: one short line that it is not in this store. No fake aisle.

### What to watch on screen

- **Store map:** the matching aisle lights up when an in-stock item is found.  
- **Bill:** lines animate in; total and UPI code update after a yes.  
- **Grok line:** may say key not set; the demo above still works fully without a key.

## Deployment

Hosted on [Railway](https://railway.app) from the GitHub repo [`Abishek-Suresh/voice-shopper`](https://github.com/Abishek-Suresh/voice-shopper).

- **Platform:** Railway Web Service  
- **Source:** GitHub `main` (auto-redeploys on push)  
- **Runtime:** Docker (`Dockerfile`) or Node (`node server.js`)  
- **Port:** `3000` (set `PORT=3000` and point public networking at the same port)  
- **Secrets:** none required  

On the live host, speech recognition and the full local assistant run in Chrome. Neural Tamil/Hindi/English voices fall back to the browser voice because the Docker image is Node-only.

## Run it locally

```bash
node server.js
```

Open http://127.0.0.1:3000/ in Chrome.

Or with Docker, which publishes port 3000:

```bash
docker compose up --build
```

No `.env` file is needed. Locally, neural voices use `python3` + `edge-tts` when available; otherwise the browser voice is used.

```bash
node test.mjs
```
