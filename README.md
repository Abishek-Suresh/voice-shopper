# Voice shopper - A prototype built for Scalar x Wispr Hackathon - India runs on Voice

## Overview

Voice Shopper is a voice-first shopping assistant designed for large supermarkets and retail stores. It enables customers to interact with the application using natural speech to communicate their grocery shopping requirements.

The application connects to a backend product catalog, which acts as the single source of truth for product information, stock availability, pricing, and exact in-store locations, including sections and aisles.

Customers can communicate in Tamil or Hindi, including mixed-language conversations with English. The assistant responds in the customer's preferred regional language through both voice and on-screen text, while displaying the corresponding English translation underneath.

Based on the customer's requests and confirmations, selected products are added to the shopping bill, and the running total is updated on the screen.

It starts and runs with no API key.

## Core functionality

- **Automatic Voice Recognition** : Speech recognition starts automatically when the application opens and resumes listening after every assistant response. No manual microphone or talk button is required.
- **Multilingual Communication** : Supports Tamil and Hindi, including mixed-language conversations with English. Responses are spoken and displayed in the customer's preferred language, with an English translation shown underneath.
- **Product Location Tracking** : When a requested product is in stock, the assistant provides its exact location using catalog information, including the store section, aisle, side, and position.
- **Real-Time Stock Availability** : If a product is out of stock, the assistant informs the customer accordingly. It does not provide a location, request a quantity, or add the unavailable product to the bill.
- **Quantity Selection** : After providing the product location, the assistant asks the customer how much of the item they would like to purchase.
- **Shopping Bill Management** : The assistant asks for confirmation before adding a product to the bill. An item is added only when the customer explicitly responds with yes. If the customer declines, the item is excluded. The running bill total remains visible and updates as items are added.
- **Product Variants** : For products with multiple varieties, such as milk and tomatoes, the assistant asks the customer to specify their preferred variant before providing its location.
- **Multiple Product Handling** : Customers can communicate their entire grocery list in a single interaction. The application processes each item sequentially, handling product availability, location, quantity, and bill confirmation individually.
- **Optional AI-Powered Intent Understanding** : When an XAI_API_KEY is configured in the .env file, Grok helps interpret unstructured or imperfect speech transcripts to identify product names, quantities, and yes/no responses. Product availability, pricing, and location are always retrieved from the backend catalog, which remains the authoritative data source. If the API key is not configured, the application falls back to its built-in catalog matching mechanism and displays a notification indicating that the API key is missing.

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
