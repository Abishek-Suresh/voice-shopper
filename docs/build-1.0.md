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
