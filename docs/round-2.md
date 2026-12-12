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
