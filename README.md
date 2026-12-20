# Voice shopper - A prototype built for Scalar x Wispr Hackathon - India runs on Voice

# YOUTUBE DEMO LINK: https://youtu.be/PniZYXiYhOE [Requesting judges to see this instead of the submitted one]

# NOTE : Competition Update & Current Project Status

The competition has officially concluded. Unfortunately, I didn't make it into the Top 15. During the actual judging window, my backend encountered issues due to network connectivity problems at the venue, which disrupted the live demonstration. I eventually managed to get everything working again after the judging session, but the technical difficulties affected my presentation.

That said, this project is still a work in progress.

The current prototype demonstrates an end-to-end voice-based shopping experience, allowing customers to interact with a virtual shopping assistant and navigate towards products within a supermarket. However, it still requires a Gemini API key, further backend development, and several bug fixes and optimizations to ensure consistent and reliable responses.

There is still considerable work ahead before this can become a stable, production-ready solution. I'm continuing to explore its possibilities and improve the implementation.


## Overview of the project

Voice Shopper is a voice-first shopping assistant designed for large supermarkets and retail stores. It enables customers to interact with the application using natural speech to communicate their grocery shopping requirements.

The application connects to a backend product catalog, which acts as the single source of truth for product information, stock availability, pricing, and exact in-store locations, including sections and aisles.

Customers can communicate in **English, Tamil, Hindi, Malayalam, Telugu, or Kannada**, including mixed-language conversations. A regional sentence is spoken and shown in that language, with English underneath. A clear English ask switches the reply to English. A short yes or a quantity stays in the language already in use. Please, hurry, or “I can’t find it” gets a short lead in that same language.

Based on the customer's requests and confirmations, selected products are added to the shopping bill, and the running total is updated on the screen. A spoken yes subtracts that quantity from the catalog. The store map is one floor: Produce and Dairy across the top, then sections A–H, four checkouts, and a left and a right entrance. Each catalog item has its own bay. A route is drawn along the walking gaps and an arrow follows it. On a phone the same plan slides sideways. It is not redrawn. Say “start from the entrance” to begin at the door again, or “I’m at staples” to correct the spot. When the owner has saved the shop UPI ID, the bill shows a code for that ID and that total. Scanning it does not close the bill.

It starts and runs with no API key. Place, stock, price, and the bill still work from the catalog alone. When a Gemini key is set, every spoken turn asks Gemini first. The UI shows whether that assist is ready.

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
- **Multilingual Communication** : Supports English, Tamil, Hindi, Malayalam, Telugu, and Kannada, including mixed-language conversations. A regional ask stays bilingual. A clear English ask is English only. The reply matches a polite, hurried, or frustrated tone.
- **Product Location Tracking** : When a requested product is in stock, the assistant says its section, aisle, and bay from the catalog. The map draws the walk from the last spot to that bay and moves an arrow along it. A phone without motion replays the walk. Say “I’m at staples” to jump to a section, or “start from the entrance” to begin at the door. Out of stock draws nothing.
- **Store Browse** : Customers can ask what else is in the store and get a short catalog summary.
- **Real-Time Stock Availability** : If a product is out of stock, the assistant informs the customer accordingly. It does not provide a location, request a quantity, or add the unavailable product to the bill. A sale that uses the last of an item says it is now out of stock.
- **Quantity Selection** : After providing the product location, the assistant asks the customer how much of the item they would like to purchase. Asking for more than the catalog has left stays on that question and says how much remains.
- **Shopping Bill Management** : The assistant asks for confirmation before adding a product to the bill. An item is added only when the customer explicitly responds with yes, including mangled Tamil or Hindi confirms. That yes subtracts the quantity from the shared catalog, in kilograms for loose goods and in packs otherwise. If the customer declines, the item is excluded. Removing a line, or clearing the bill before payment, puts that quantity back. The running bill total remains visible and updates as items are added.
- **Payment** : Say pay, or yes once the bill is ready. Razorpay opens on the shop page. The bill closes only after Razorpay confirms the payment. The shop UPI code can still be scanned, and it does not by itself close the bill.
- **Product Variants** : For products with multiple varieties, such as milk and tomatoes, the assistant asks the customer to specify their preferred variant before providing its location.
- **Multiple Product Handling** : Customers can communicate their entire grocery list in a single interaction. The application processes each item sequentially, handling product availability, location, quantity, and bill confirmation individually.
- **Local Intent Understanding** : Browse, find, price, stock, bill, pay, help, greet, and cancel still run from the catalog when no key is set, or when Gemini does not answer. A real grocery this shop does not stock is “not present in the shop.” Gibberish asks for an item name.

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

A turn the catalog already understands stays local. A messy or unknown line is sent to `/api/understand`. **Gemini is preferred** when a key is present; if Gemini fails or is unset, the server falls back to **Grok**. The prompt includes this shop’s live catalog — name, aisle, price, stock, and the Tamil, Hindi, Malayalam, Telugu, Kannada, and English names — plus the rules for variants, missing groceries, and non-items. Gemini also marks the language and the tone (polite, brief, urgent, or frustrated). A reply Gemini accepts is remembered, so the same grocery or non-item still works when Gemini is offline. The spoken line follows that tone in the customer’s language. A rewrite the shop understands is the reply that is used. Aisle, price, and stock in the spoken answer still come only from the catalog. If the model is down, over the daily cap, or returns nothing the shop can run, the local catalog answers.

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

The design is written up in [DESIGN.md](DESIGN.md): the catalog is the only source of aisle, price, and stock. Gemini rewrites each turn into one command. The local catalog answers when Gemini is off, over the daily cap, or returns nothing the shop can run.

### Assist budget

`/api/understand` spends Gemini or Grok only when the catalog cannot answer, including when that route is called directly. After the budget, the route stops and the shopper still gets the local catalog answer. `/api/status` says whether assist is ready. It does not publish the remaining budget. The bill stays in this browser tab across a refresh. A phrase Gemini taught stays in this tab only.

| Limit | Default | What happens after it |
| --- | --- | --- |
| One shopper, 10 minutes | 8 assist calls | Later calls stay on the local catalog |
| One shopper, per day | 24 assist calls | Later calls stay on the local catalog |
| Gemini, whole app, per day | 16 calls | Gemini is skipped; Grok is still tried |
| Grok, whole app, per day | 40 calls | Grok is skipped; local catalog answers |
| Neural speech, one shopper, 10 minutes | 40 clips | Later lines use the browser voice |
| Neural speech, one shopper, per day | 200 clips | Later lines use the browser voice |
| Wispr, one address, 10 minutes | 8 clips | Later turns use the browser microphone |
| Wispr, one address, per day | 24 clips | Later turns use the browser microphone |
| Owner login, one address, 10 minutes | 8 attempts | Later attempts wait |
| Stock sale or return, one address, 10 minutes | 30 | Later changes wait |
| Stock sale or return, whole shop, per day | 800 | Later changes wait |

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
| **LLM assist (Gemini)** | `GEMINI_API_KEY` | Rewrites a line the catalog cannot answer into one command (preferred) |
| **LLM assist (Grok)** | `XAI_API_KEY` | Same assist path when Gemini is off or unavailable |

**Do not commit real keys.** Keep `.env` gitignored. Ship `.env.example` with empty placeholders only.

## Catalog

### Purpose

The catalog is the only source of truth for this demo store. The assistant never invents an aisle, a price, or a stock count. Every spoken place, out-of-stock reply, bill line, map highlight, and browse summary is read from these rows. `public/catalog.js` is the seed. With `npm run stack`, the catalog service owns the live rows in `data/catalog.json`, and the shop floor refreshes them from `GET /api/catalog/items`. If that service is down, the page keeps the seed.

Each product has Tamil, Hindi, Malayalam, Telugu, Kannada, and English names. Parents such as milk and tomato ask for a variant before a sellable row is chosen. Papaya is kept at stock `0` so judges can demo the finished-stock path. The seed is the whole shop. Aisle C names the drink brands. The table is a sample, not the whole shop.

### A sample of the catalog

| Item | Section | Aisle | Bay | Price | Stock | Say it as |
| --- | --- | --- | --- | --- | --- | --- |
| Onion | Fresh produce | vegetables | 1 | ₹40/kg | 30 | vengayam, pyaaz, onion |
| Banana | Fresh produce | fruits | 1 | ₹48/kg | 22 | vazhai, kela, banana |
| Papaya | Fresh produce | fruits | 2 | ₹40/kg | **0 (out of stock)** | pappaali, papita, papaya |
| Country tomato | Fresh produce | vegetables | 2 | ₹30/kg | 15 | country / nattu (after thakkali / tamatar) |
| Bangalore tomato | Fresh produce | vegetables | 3 | ₹36/kg | 9 | bangalore (after thakkali / tamatar) |
| Aavin standard milk | Dairy | milk, fridge | 1 | ₹48/L | 24 | paal / doodh → standard |
| Aavin toned milk | Dairy | milk, fridge | 2 | ₹52/L | 18 | paal / doodh → toned |
| Aavin slim milk | Dairy | milk, fridge | 3 | ₹54/L | 6 | paal / doodh → slim |
| Bread | Packaged foods | B, east side | 4 | ₹45/pack | 12 | bread, double roti |
| Rice | Staples | E, east side | 2 | ₹62/kg | 40 | arisi, chawal, rice |

Tomato and milk are asked as the parent first; the assistant then asks which variant. A real grocery this shop does not stock (guava, breadfruit) is “not present in the shop”; gibberish or a non-item (laptop, asdf) asks for an item name. With no model key, a local grocery list makes the same split. Mango and toothpaste are in the catalog.

## Versions

Each round has its own note, including how that version is built and what changed from the one before it. Round 3 build 1.0 is the official published shop. Build 1.1 is the larger floor, the bigger catalog, and the polished interface. Its release tag `round-3-build-1.1` stays at `4cafc15`. The finished line is tag `round-3-build-1.1-end`. The shop is https://voice-shopper-1-1-production.up.railway.app/. Build 1.2 is the released shop after that checkpoint, tag `round-3-build-1.2`, at https://voice-shopper-1-2-production.up.railway.app. The living technical reference for the latest build is [TECHNICAL.md](TECHNICAL.md). The December pentest and the fixes are in [docs/pentest.md](docs/pentest.md).

| | Note |
| --- | --- |
| Round 2 | [docs/round-2.md](docs/round-2.md) |
| Round 3 build 1.0 | [docs/build-1.0.md](docs/build-1.0.md) |
| Round 3 build 1.1 | [docs/build-1.1.md](docs/build-1.1.md) |
| Round 3 build 1.2 | [docs/build-1.2.md](docs/build-1.2.md) |

## Example conversation path

Use Chrome. Allow the mic. Wait until the status says **Listening**. Speak naturally; there is no talk button.

### Path A — Tamil item to bill (about 60 seconds)

1. Say: **vengayam**  
   Expect: onion place in Tamil + English, Fresh produce bay 1, then “how much?”
2. Say: **2 kg**  
   Expect: confirm add to bill (still bilingual).
3. Say: **billil serthudunga** (or **yes**)  
   Expect: item added, bill total updates, onion stock drops by 2 kg. If the owner saved a UPI ID, that code appears.  
4. Say: **pay** (or **yes** once nothing else is waiting)  
   Expect: Razorpay opens. The bill closes only after Razorpay confirms. The 2 kg stays off the catalog. There is no Paid-by-UPI button.
5. Say: **what else do you have in store**  
   Expect: short catalog summary (not “say the item again”).

### Path B — Hindi item to bill (about 60 seconds)

1. Say: **pyaaz kahan hai**  
   Expect: onion place in Hindi + English, Fresh produce bay 1, then “kitna?” / how much.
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

### Path E — Item this shop does not stock

1. Say: **guava** or **breadfruit**  
   Expect: “not present in the shop.” No aisle, no quantity. “asdf” or “laptop” asks for an item name instead.
2. Say: **where is the mango** or **aam kahan hai**  
   Expect: mango, Fresh produce, fruits, bay 4, then how much. **aam** by itself, while a quantity or a bill is waiting, still means yes in Tamil.

### What to watch on screen

- **Store map:** the matching section lights up. A route runs along the aisle gaps to that bay, and the arrow walks it. The same eight-section plan is used on a phone; slide it sideways. Out of stock has no pin and no route.
- **Bill:** lines animate in; total updates after a yes. The UPI code is the ID the owner saved, for that total. Scanning it does not close the bill. Say pay to open Razorpay.
- **Assist line:** may say Gemini is ready, or that no key is set. The demo above still works without a key.

## Deployment

Hosted on [Railway](https://railway.app) from the GitHub repo [`Abishek-Suresh/voice-shopper`](https://github.com/Abishek-Suresh/voice-shopper).

- **Official shop (Round 3 build 1.0):** https://voice-shopper-next-production.up.railway.app — [docs/build-1.0.md](docs/build-1.0.md)
- **Round 2:** https://voice-shopper-production.up.railway.app — pinned to tag `round-2` — [docs/round-2.md](docs/round-2.md)
- **Build 1.1:** https://voice-shopper-1-1-production.up.railway.app/ — the larger floor, bigger catalog, and polished interface. Release tag `round-3-build-1.1` stays at `4cafc15`. The finished line is tag `round-3-build-1.1-end`. Notes are in [docs/build-1.1.md](docs/build-1.1.md).
- **Build 1.2:** https://voice-shopper-1-2-production.up.railway.app — release tag `round-3-build-1.2`. Same aisle signs as build 1.1. Brand packs sit under those categories. Postgres is used when `DATABASE_URL` is set. — [docs/build-1.2.md](docs/build-1.2.md)
- **Runtime:** Docker (`Dockerfile`) or Node (`node server.js`)
- **Port:** `3000` (set `PORT=3000` and point public networking at the same port)
- **Secrets:** none required for the shop floor  

On the live host, speech recognition and the full local assistant run in Chrome. The Docker image includes `edge-tts` for the neural voices. If that call fails, the page uses the browser voice.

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
<img width="1684" height="1191" alt="Recognition-certificate-Abishek-S" src="https://github.com/user-attachments/assets/2824b258-b6f1-4456-aaa4-028328b916a0" />
