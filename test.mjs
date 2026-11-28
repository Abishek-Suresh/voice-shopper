import assert from "node:assert/strict";
import { createSession, resolveUtterance } from "./public/resolve.js";

const shopper = createSession();
const onion = resolveUtterance("vengayam", shopper);
assert.match(onion.en, /Vegetables/);
assert.match(onion.en, /How much/);
assert.match(onion.en, /30 in stock|near the entrance/);
assert.equal(onion.added, null);
assert.equal(shopper.bill.length, 0);
const amount = resolveUtterance("2 kg", shopper);
assert.match(amount.en, /Add it to the bill/);
assert.equal(shopper.bill.length, 0);
const addedOnion = resolveUtterance("yes", shopper);
assert.equal(addedOnion.added.id, "onion");
assert.equal(shopper.bill[0].amount, 2);
assert.equal(shopper.bill[0].total, 80);

const gone = resolveUtterance("I do not find papaya anywhere in the store", createSession());
assert.match(gone.en, /out of stock/i);
assert.match(gone.say, /பப்பாளி/);
assert.match(gone.say, /இல்லை/);
assert.equal(gone.added, null);

const milk = createSession();
const ask = resolveUtterance("paal", milk);
assert.match(ask.en, /variants/i);
assert.match(ask.say, /எது/);
assert.equal(milk.openParentId, "aavin");
const chosen = resolveUtterance("standard", milk);
assert.equal(chosen.location.id, "aavin-standard");
assert.equal(milk.bill.length, 0);
assert.match(chosen.en, /How much/);
resolveUtterance("1", milk);
resolveUtterance("aam", milk);
assert.equal(milk.bill[0].price, 48);

const papita = resolveUtterance("papita kahan hai", createSession());
assert.equal(papita.location.id, "papaya");
assert.match(papita.say, /पपीता/);
assert.match(papita.en, /out of stock/i);

const tamater = resolveUtterance("tamater kahan hai", createSession());
assert.equal(tamater.location, null);
assert.match(tamater.say, /कौनसा/);

const confirm = createSession();
confirm.language = "hi";
confirm.pending = {
  item: { id: "papaya", name: "Papaya", price: 40, unit: "kg", byWeight: true, section: "Vegetables", aisle: "1", side: "right", position: "halfway along" },
  stage: "bill",
  amount: 1,
};
const slang = createSession();
slang.language = "ta";
slang.pending = {
  item: { id: "onion", name: "Onion", price: 40, unit: "kg", byWeight: true, section: "Vegetables", aisle: "1", side: "right", position: "near the entrance" },
  stage: "bill",
  amount: 1,
};
const addedSlang = resolveUtterance("billil serkavum", slang);
assert.equal(addedSlang.added.id, "onion");
assert.match(addedSlang.en, /Added to the bill/);
const slangAgain = createSession();
slangAgain.language = "ta";
slangAgain.pending = {
  item: { id: "onion", name: "Onion", price: 40, unit: "kg", byWeight: true, section: "Vegetables", aisle: "1", side: "right", position: "near the entrance" },
  stage: "bill",
  amount: 1,
};
const addedHonorific = resolveUtterance("billil serthudunga", slangAgain);
assert.equal(addedHonorific.added.id, "onion");

const addedHindi = resolveUtterance("han, kripya ise bill mein jod den", confirm);
assert.equal(addedHindi.added.id, "papaya");
assert.match(addedHindi.en, /Added to the bill/);
assert.equal(confirm.bill.length, 1);

const hindi = resolveUtterance("doodh kahan hai", createSession());
assert.equal(hindi.location, null);
assert.match(hindi.en, /variants/i);
assert.match(hindi.say, /कौनसा/);

const list = createSession();
const first = resolveUtterance("pappaali, thakkali, aavin paal", list);
assert.match(first.en, /out of stock/i);
assert.match(first.en, /variants/i);
assert.equal(first.added, null);
assert.equal(list.pending, null);
assert.equal(list.openParentId, "tomato");

const misheard = resolveUtterance("papali roman something", createSession());
assert.equal(misheard.location.id, "papaya");
assert.equal(misheard.added, null);
assert.match(misheard.say, /பப்பாளி/);
assert.match(misheard.en, /out of stock/i);

const spoken = resolveUtterance(
  "Pappali romba nerama thedikittu iruken aana kedaiika maatingithu",
  createSession(),
);
assert.equal(spoken.location.id, "papaya");
assert.match(spoken.say, /இல்லை/);
assert.match(spoken.en, /out of stock/i);

const missing = resolveUtterance("xyzzy", createSession());
assert.match(missing.say, /சொல்லுங்க/);
assert.match(missing.en, /again/i);

console.log("resolve checks passed");
