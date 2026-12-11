# Voice shopper - A prototype built for Scalar x Wispr Hackathon - India runs on Voice

# YOUTUBE DEMO LINK: https://youtu.be/PniZYXiYhOE [Requesting judges to see this instead of the submitted one]

## Overview

Voice Shopper is a voice-first shopping assistant designed for large supermarkets and retail stores. It enables customers to interact with the application using natural speech to communicate their grocery shopping requirements.

The application connects to a backend product catalog, which acts as the single source of truth for product information, stock availability, pricing, and exact in-store locations, including sections and aisles.

Customers can communicate in **English, Tamil, Hindi, Malayalam, Telugu, or Kannada**, including mixed-language conversations. English speech gets an English-only reply. A regional sentence gets that language through both voice and on-screen text, with the English translation underneath. After a regional language is used once, later English-only answers still stay bilingual.

Based on the customer's requests and confirmations, selected products are added to the shopping bill, and the running total is updated on the screen. A spoken yes subtracts that quantity from the catalog. A store map draws a walking line to that spot. The first line starts at the entrance. The next product continues from the last spot. Say “start from the entrance” to begin at the door again. When the owner has saved the shop UPI ID, the bill shows a code for that ID and that total.

It starts and runs with no API key. Understanding, intents, and messy-speech recovery run locally, so a judge clone behaves the same as a developer machine. The UI shows whether optional Gemini / Grok assist is ready.

## Who it is for

Voice Shopper is made for **offline supermarket customers** — people who still walk the aisle, check fresh produce in person, and want place, stock, and bill help without typing. It does not try to replace Blinkit, Zepto, Swiggy Instamart, or BigBasket. It improves the trip for shoppers who already prefer the store.

India remains overwhelmingly an offline grocery market. Useful distinction: people who shop offline, people who order online, and people who use both.

| Figure | What it means | Source |
| --- | --- | --- |
| **98.2% offline / 1.8% online** | Share of India’s food & grocery retail market **by value** (FY2025). Offline still dominates; online is a thin layer, mostly urban quick commerce. | 1Lattice analysis (industry retail breakdowns citing FY25 offline/online split for food & grocery) |
| **61% supermarket / 45% online** | Share of surveyed consumers who reported buying everyday food from supermarkets vs online stores (multiple-response — the same person can be in both). | Statista Consumer Insights, 2025 |
| **76%** | Found in-store grocery shopping more enjoyable than online. | Mintel (Indian internet users) |
| **>50%** | Preferred buying fresh / perishable products in person. | Mintel |
| **79%** | Agreed online grocery is more convenient — convenience does not fully replace the in-person trip. | Mintel |
| **85% vs 14%** | Lower-middle-income consumers surveyed preferred offline grocery shopping vs online. | Home Credit study, 2025 |

**Product implication:** Voice Shopper is built for the aisle experience that still carries almost all grocery rupees — speak the list, trust the catalog for place and stock, highlight the map, confirm the bill, pay the shop's UPI — not for last-mile delivery.

## Core functionality

- **Automatic Voice Recognition** : Speech recognition starts automatically when the application opens and resumes listening after every assistant response. No manual microphone or talk button is required.
- **Multilingual Communication** : Supports English, Tamil, Hindi, Malayalam, Telugu, and Kannada, including mixed-language conversations. Regional replies stay bilingual after a regional language is used.
- **Product Location Tracking** : When a requested product is in stock, the assistant provides its exact location using catalog information, including the store section, aisle, side, and position. The store map marks that spot with a point. The next item is measured from the last place. Say “start from the entrance” to begin at the door again.
- **Store Browse** : Customers can ask what else is in the store and get a short catalog summary.
- **Real-Time Stock Availability** : If a product is out of stock, the assistant informs the customer accordingly. It does not provide a location, request a quantity, or add the unavailable product to the bill. A sale that uses the last of an item says it is now out of stock.
- **Quantity Selection** : After providing the product location, the assistant asks the customer how much of the item they would like to purchase. Asking for more than the catalog has left stays on that question and says how much remains.
- **Shopping Bill Management** : The assistant asks for confirmation before adding a product to the bill. An item is added only when the customer explicitly responds with yes, including mangled Tamil or Hindi confirms. That yes subtracts the quantity from the shared catalog, in kilograms for loose goods and in packs otherwise. If the customer declines, the item is excluded. Removing a line, or clearing the bill before payment, puts that quantity back. The running bill total remains visible and updates as items are added.
- **Payment** : Say pay, or yes once the bill is ready. Razorpay opens on the shop page. The bill closes only after Razorpay confirms the payment. The shop UPI code can still be scanned, and it does not by itself close the bill.
- **Product Variants** : For products with multiple varieties, such as milk and tomatoes, the assistant asks the customer to specify their preferred variant before providing its location.
- **Multiple Product Handling** : Customers can communicate their entire grocery list in a single interaction. The application processes each item sequentially, handling product availability, location, quantity, and bill confirmation individually.
- **Local Intent Understanding** : Browse, find, price, stock, bill, pay, help, greet, and cancel intents are handled locally from the catalog. No secret key is required for this intelligence. The UI still reports whether optional Gemini / Grok assist is ready.

## Intelligence (local vs ChatGPT-style)

**This hackathon demo is intelligent without any secret key.** Understanding, intents, mishear recovery, bilingual replies, and catalog-honest place/stock/price all run locally in the browser and Node server. Judges and clones get the full shopping flow with an empty `.env`.

### Optional Wispr Flow speech-to-text

Chrome Web Speech struggles with Tamil / Malayalam. For Scaler × Wispr, set a Flow API key so the mic is transcribed by Wispr instead:

```bash
# Optional — better Tamil / Hindi / Malayalam listening
WISPR_API_KEY=your_wispr_key_here
```

Tap **தமிழ் / हिंदी / മലയാളം / EN** in the header to force the ear language (Tamil must be selected explicitly in Flow). Catalog aliases are sent as `dictionary_context`. Without a key, Chrome ASR + local phonetic repair still runs.

### Optional Gemini / Grok assist

Every spoken turn is sent to `/api/understand` before the local catalog decides. **Gemini is preferred** when a key is present; if Gemini fails or is unset, the server falls back to **Grok**. The prompt includes this shop’s live catalog — name, aisle, price, stock, and the Tamil, Hindi, Malayalam, Telugu, Kannada, and English names — plus the rules for variants, missing groceries, and non-items. Gemini also marks the language and the tone (polite, brief, urgent, or frustrated). A reply Gemini accepts is remembered, so the same grocery or non-item still works when Gemini is offline. The spoken line follows that tone in the customer’s language. A rewrite the shop understands is the reply that is used. Aisle, price, and stock in the spoken answer still come only from the catalog. If the model is down, over the daily cap, or returns nothing the shop can run, the local catalog answers.

```bash
# Optional — not required for the hackathon demo
# Prefer Gemini; Grok is the fallback
GEMINI_API_KEY=your_gemini_key_here
GEMINI_MODEL=gemini-3.8-flash
USE_GEMINI=1

XAI_API_KEY=your_xai_key_here
GROK_MODEL=grok-4.7
USE_GROK=1
```

Set `USE_GEMINI=0` or `USE_GROK=0` to disable one provider. `GOOGLE_API_KEY` is accepted as an alias for `GEMINI_API_KEY`.

The design is written up in [DESIGN.md](DESIGN.md): catalog as the only facts, a local state machine for the trip, and paid models only as a rewrite when the local hear is weak.

### Assist budget

`/api/understand` is the only route that spends the Gemini and Grok keys. A flood cannot keep calling them. After the budget, that route stops and the shopper still gets the local catalog answer, so aisle, bill, and speech keep working. `/api/status` reports how many Gemini and Grok calls have been used today. The bill stays in this browser tab across a refresh.

| Limit | Default | What happens after it |
| --- | --- | --- |
| One shopper, 10 minutes | 8 assist calls | Later calls stay on the local catalog |
| One shopper, per day | 24 assist calls | Later calls stay on the local catalog |
| Gemini, whole app, per day | 16 calls | Gemini is skipped; Grok is still tried |
| Grok, whole app, per day | 40 calls | Grok is skipped; local catalog answers |
| Neural speech, one shopper, 10 minutes | 40 clips | Later lines use the browser voice |

```bash
GEMINI_DAILY_CAP=16
GROK_DAILY_CAP=40
ASSIST_IP_BURST=8
ASSIST_IP_DAILY=24
SPEAK_IP_BURST=40
```

Gemini's free tier is 20 requests per day on Gemini 3.8 Flash. The default cap stays under that. Counts reset at UTC midnight and whenever the server restarts.

| Mode | Needs `.env` key? | What you get |
| --- | --- | --- |
| **Local (default)** | No | Catalog-grounded shopping + Chrome ASR |
| **Wispr ear** | `WISPR_API_KEY` | Flow STT for regional speech; local intents unchanged |
| **LLM assist (Gemini)** | `GEMINI_API_KEY` | Rewrites messy / natural asks into catalog commands (preferred) |
| **LLM assist (Grok)** | `XAI_API_KEY` | Same assist path when Gemini is off or unavailable |

**Do not commit real keys.** Keep `.env` gitignored. Ship `.env.example` with empty placeholders only.

## Catalog

### Purpose

The catalog is the only source of truth for this demo store. The assistant never invents an aisle, a price, or a stock count. Every spoken place, out-of-stock reply, bill line, map highlight, and browse summary is read from these rows. `public/catalog.js` is the seed. With `npm run stack`, the catalog service owns the live rows in `data/catalog.json`, and the shop floor refreshes them from `GET /api/catalog/items`. If that service is down, the page keeps the seed.

It also carries Tamil, Hindi, and English aliases so the same product can be asked for as **vengayam**, **pyaaz**, or **onion**. Parents such as milk and tomato ask for a variant before a sellable row is chosen. Papaya is kept at stock `0` so judges can demo the finished-stock path.

### Demo store items

| Item | Section | Aisle | Side / position | Price | Stock | Say it as |
| --- | --- | --- | --- | --- | --- | --- |
| Onion | Vegetables | 1 | right, near the entrance | ₹40/kg | 30 | vengayam, pyaaz, onion |
| Banana | Vegetables | 1 | right, fruit bay near the back | ₹48/kg | 22 | vazhai, kela, banana |
| Papaya | Vegetables | 1 | right, halfway along | ₹40/kg | **0 (out of stock)** | pappaali, papita, papaya |
| Country tomato | Vegetables | 1 | left, first tomato crate | ₹30/kg | 15 | country / nattu (after thakkali / tamatar) |
| Bangalore tomato | Vegetables | 1 | left, second tomato crate | ₹36/kg | 9 | bangalore (after thakkali / tamatar) |
| Aavin standard milk | Dairy | 4 | left, first bay | ₹48/L | 24 | paal / doodh → standard |
| Aavin toned milk | Dairy | 4 | left, second bay | ₹52/L | 18 | paal / doodh → toned |
| Aavin slim milk | Dairy | 4 | left, third bay | ₹54/L | 6 | paal / doodh → slim |
| Bread | Bakery | 3 | left, end of the aisle | ₹45/pack | 12 | bread, double roti |
| Rice | Staples | 6 | right, middle of the aisle | ₹62/kg | 40 | arisi, chawal, rice |

Tomato and milk are asked as the parent first; the assistant then asks which variant. Gemini decides the rest: a real grocery this shop does not stock (mango, toothpaste) is “not present in the shop”; gibberish or a non-item (laptop, asdf) asks for an item name. With no model key, a local grocery list makes the same split.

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
   Expect: item added, bill total updates, onion stock drops by 2 kg. If the owner saved a UPI ID, that code appears.  
4. Say: **paid** (or tap **Paid by UPI**)  
   Expect: the bill closes. The 2 kg stays off the catalog.
5. Say: **what else do you have in store**  
   Expect: short catalog summary (not “say the item again”).

### Path B — Hindi item to bill (about 60 seconds)

1. Say: **pyaaz kahan hai**  
   Expect: onion place in Hindi + English, aisle 1 highlighted, then “kitna?” / how much.
2. Say: **do kilo** or **2 kg**  
   Expect: confirm add to bill (still bilingual).
3. Say: **haan, kripya ise bill mein jod den** (or **han**)  
   Expect: item added, bill total updates, stock drops. If the owner saved a UPI ID, that code appears.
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
   Expect: “Mango is not present in the shop.” No fake aisle. “asdf” or “laptop” asks for an item name instead.

### What to watch on screen

- **Store map:** the matching aisle lights up when an in-stock item is found.  
- **Bill:** lines animate in; total updates after a yes. The UPI code is the ID the owner saved, for that total. **Paid by UPI** closes it without putting stock back.  
- **Assist line:** may say Gemini / Grok key not set; the demo above still works fully without a key.

## Deployment

Hosted on [Railway](https://railway.app) from the GitHub repo [`Abishek-Suresh/voice-shopper`](https://github.com/Abishek-Suresh/voice-shopper).

- **Platform:** Railway Web Service  
- **Source:** GitHub `main` (auto-redeploys on push)  
- **Runtime:** Docker (`Dockerfile`) or Node (`node server.js`)  
- **Port:** `3000` (set `PORT=3000` and point public networking at the same port)  
- **Secrets:** none required  

On the live host, speech recognition and the full local assistant run in Chrome. Neural Tamil/Hindi/English voices fall back to the browser voice because the Docker image is Node-only.

## Run it locally

The shop floor alone:

```bash
node server.js
```

Open http://127.0.0.1:3000/ in Chrome. This process serves the floor, the sale and return routes, the shop UPI record, and `/admin/`. Login needs `JWT_SECRET` and `ADMIN_PASSWORD`.

The store stack (two catalog replicas, two owner-login replicas, the voice process, and a health-checked gateway):

```bash
npm run stack
```

Shop floor: http://127.0.0.1:3000/  
Owner desk: http://127.0.0.1:3000/admin/  
Local login, unless you set `ADMIN_USER` and `ADMIN_PASSWORD`: `owner` / `owner`

The floor does not link to the desk. On the desk, **Shop UPI** saves the ID customers scan (`shop@bank`) and the name shown in their UPI app. If that field is empty, the shop uses `SHOP_UPI_ID` and `SHOP_PAYEE` from the host environment. Optional Razorpay test checkout uses `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` from `.env`. Those keys stay on the server. Without them, the scan path still works.

Or with Docker, which publishes port 3000:

```bash
docker compose up --build
```

No `.env` file is needed. Locally, neural voices use `python3` + `edge-tts` when available; otherwise the browser voice is used.

```bash
node test.mjs
```
