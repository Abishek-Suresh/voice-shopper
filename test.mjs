import assert from "node:assert/strict";
import { createSession, resolveUtterance, upiLink, normalizeUtterance, detectIntent } from "./public/resolve.js";

const shopper = createSession();
const onion = resolveUtterance("vengayam", shopper);
assert.match(onion.en, /Vegetables/);
assert.match(onion.en, /How much/);
assert.match(onion.en, /30 in stock|near the entrance/);
assert.equal(onion.added, null);
assert.equal(shopper.bill.length, 0);
assert.equal(shopper.language, "ta");
assert.match(onion.say, /[\u0B80-\u0BFF]/);
const amount = resolveUtterance("2 kg please", shopper);
assert.equal(shopper.language, "ta");
assert.match(amount.en, /Add it to the bill/);
assert.match(amount.say, /[\u0B80-\u0BFF]/);
assert.equal(shopper.bill.length, 0);
const addedOnion = resolveUtterance("yes add it to the bill", shopper);
assert.equal(shopper.language, "ta");
assert.equal(addedOnion.added.id, "onion");
assert.match(addedOnion.say, /[\u0B80-\u0BFF]/);
assert.equal(shopper.bill[0].amount, 2);
assert.equal(shopper.bill[0].total, 80);

const gone = resolveUtterance("I do not find papaya anywhere in the store", createSession());
assert.match(gone.en, /out of stock/i);
assert.equal(gone.say, gone.en);
assert.equal(gone.added, null);
assert.equal(gone.location.id, "papaya");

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

assert.equal(normalizeUtterance("serthu vidunga da", "bill"), "yes");
assert.equal(normalizeUtterance("bill la add pannunga", "bill"), "yes");
assert.equal(normalizeUtterance("bilseyarthi", "bill"), "yes");
assert.equal(normalizeUtterance("venda", "bill"), "no");
assert.equal(normalizeUtterance("rendu kilo", "qty"), "2");
const localYes = createSession();
localYes.language = "ta";
localYes.pending = {
  item: { id: "onion", name: "Onion", price: 40, unit: "kg", byWeight: true, section: "Vegetables", aisle: "1", side: "right", position: "near the entrance" },
  stage: "bill",
  amount: 1,
};
assert.equal(resolveUtterance(normalizeUtterance("serthu vidunga da", "bill"), localYes).added.id, "onion");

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
assert.match(missing.en, /don't have|not in this store/i);
assert.equal(missing.say, missing.en);

const mango = resolveUtterance("where is the mango", createSession());
assert.match(mango.en, /don't have mango/i);
assert.doesNotMatch(mango.en, /onion|tomato|banana|milk|rice|bread/i);
assert.equal(mango.location, null);
assert.equal(mango.added, null);

const hindiMangoSession = createSession();
const hindiMango = resolveUtterance("aam kahan hai", hindiMangoSession);
assert.match(hindiMango.en, /don't have mango/i);
assert.equal(hindiMango.location, null);
assert.equal(hindiMango.added, null);
assert.equal(hindiMangoSession.language, "hi");
assert.match(hindiMango.say, /[\u0900-\u097F]/);

assert.equal(resolveUtterance("breadfruit", createSession()).location, null);
assert.match(resolveUtterance("breadfruit", createSession()).en, /don't have/i);
assert.equal(resolveUtterance("bandana", createSession()).location, null);
assert.equal(resolveUtterance("panama", createSession()).location, null);
assert.equal(resolveUtterance("breadboard", createSession()).location, null);

const browse = resolveUtterance("what else do you have in store", createSession());
assert.match(browse.en, /In this store we have/i);
assert.match(browse.en, /Banana/);
assert.match(browse.en, /Onion/);
assert.doesNotMatch(browse.en, /don't have what/i);
assert.ok(Array.isArray(browse.shelf));
assert.ok(browse.shelf.length >= 4);
assert.ok(browse.shelf.some((row) => row.id === "onion"));

const availableAsk = resolveUtterance("what are available in the store", createSession());
assert.match(availableAsk.en, /In this store we have/i);
assert.ok(availableAsk.shelf?.length >= 4);

const availableHi = createSession();
const availableHiReply = resolveUtterance("दुकान में क्या क्या है", availableHi);
assert.equal(availableHi.language, "hi");
assert.ok(availableHiReply.shelf?.length >= 4);
assert.match(availableHiReply.say, /[\u0900-\u097F]/);

const availableTaRoman = createSession();
const availableTaReply = resolveUtterance("Enna Enna items irukku shop la", availableTaRoman);
assert.equal(availableTaRoman.language, "ta");
assert.ok(availableTaReply.shelf?.length >= 4);
assert.match(availableTaReply.say, /[\u0B80-\u0BFF]/);
assert.match(availableTaReply.en, /In this store we have/i);

// After Tamil, a clear English ask switches to English-only replies.
const switchToEn = createSession();
resolveUtterance("vengayam", switchToEn);
assert.equal(switchToEn.language, "ta");
resolveUtterance("2 kg please", switchToEn);
assert.equal(switchToEn.language, "ta");
const enAsk = resolveUtterance("where is the banana", switchToEn);
assert.equal(switchToEn.language, "en");
assert.equal(enAsk.say, enAsk.en);
assert.doesNotMatch(enAsk.say, /[\u0B80-\u0BFF]/);

const help = resolveUtterance("help", createSession());
assert.match(help.en, /item|what is in the store/i);
assert.match(help.en, /onion|vengayam|pyaaz/i);

const hindiGuide = createSession();
const hindiGuideReply = resolveUtterance("hindi", hindiGuide);
assert.doesNotMatch(hindiGuideReply.en, /don't have hindi/i);
assert.match(hindiGuideReply.en, /Speak an item|grocery|pyaaz|onion/i);
assert.equal(hindiGuide.language, "hi");
assert.match(hindiGuideReply.say, /[\u0900-\u097F]/);

const tamilGuide = createSession();
const tamilGuideReply = resolveUtterance("speak tamil", tamilGuide);
assert.doesNotMatch(tamilGuideReply.en, /don't have tamil/i);
assert.equal(tamilGuide.language, "ta");
assert.match(tamilGuideReply.say, /[\u0B80-\u0BFF]/);

const englishGuide = resolveUtterance("can you speak hindi", createSession());
assert.doesNotMatch(englishGuide.en, /don't have/i);
assert.match(englishGuide.en, /UPI|aisle|item/i);

const tamilScriptGuide = createSession();
const tamilScriptReply = resolveUtterance("தமிழில் பேசு", tamilScriptGuide);
assert.doesNotMatch(tamilScriptReply.en, /don't have/i);
assert.equal(tamilScriptGuide.language, "ta");

const hindiScriptGuide = createSession();
const hindiScriptReply = resolveUtterance("मुझे हिंदी में बताओ", hindiScriptGuide);
assert.doesNotMatch(hindiScriptReply.en, /don't have/i);
assert.equal(hindiScriptGuide.language, "hi");

const price = resolveUtterance("how much is onion", createSession());
assert.match(price.en, /40 rupees/i);

const stock = resolveUtterance("do you have banana", createSession());
assert.match(stock.en, /Yes/i);
assert.match(stock.en, /Banana/i);

const greet = resolveUtterance("hello", createSession());
assert.match(greet.en, /Hi/i);

const billAsk = createSession();
billAsk.bill.push({ id: "onion", name: "Onion", amount: 1, unit: "kg", price: 40, total: 40, byWeight: true });
const bill = resolveUtterance("what is on my bill", billAsk);
assert.match(bill.en, /Onion/);
assert.match(bill.en, /40/);

assert.equal(detectIntent("what else do you have in store", "what else do you have in store", [], createSession()).intent, "browse");

const emptyAsk = resolveUtterance("please", createSession());
assert.match(emptyAsk.en, /again|didn't catch|grocery item/i);

const mishearTranslate = resolveUtterance("translate", createSession());
assert.doesNotMatch(mishearTranslate.en, /don't have translate/i);
assert.match(mishearTranslate.en, /didn't catch|grocery item|onion|milk/i);

const mishearElse = resolveUtterance("else", createSession());
assert.doesNotMatch(mishearElse.en, /don't have else/i);
assert.match(mishearElse.en, /In this store we have|didn't catch|grocery/i);

const mishearThanks = resolveUtterance("thank you", createSession());
assert.doesNotMatch(mishearThanks.en, /don't have/i);
assert.match(mishearThanks.en, /No problem|grocery item|onion/i);

const englishOnion = resolveUtterance("where is the onion", createSession());
assert.equal(englishOnion.location.id, "onion");
assert.equal(englishOnion.say, englishOnion.en);
assert.match(englishOnion.en, /How much/);
assert.doesNotMatch(englishOnion.say, /[\u0B80-\u0BFF\u0900-\u097F]/);

const banana = resolveUtterance("banana", createSession());
assert.equal(banana.location.id, "banana");
assert.match(banana.en, /How much/);
assert.match(banana.en, /fruit bay|aisle 1/i);
assert.equal(banana.say, banana.en);

const vazhai = resolveUtterance("vazhai pazham", createSession());
assert.equal(vazhai.location.id, "banana");
assert.match(vazhai.say, /வாழை/);

const kela = resolveUtterance("kela kahan hai", createSession());
assert.equal(kela.location.id, "banana");
assert.match(kela.say, /केला/);

const malayalam = createSession();
const savala = resolveUtterance("savala evide", malayalam);
assert.equal(malayalam.language, "ml");
assert.equal(savala.location.id, "onion");
assert.match(savala.say, /[\u0D00-\u0D7F]/);
assert.match(savala.en, /Onion|aisle 1/i);
const mlQty = resolveUtterance("randu kilo", malayalam);
assert.match(mlQty.en, /Add it to the bill/);
assert.match(mlQty.say, /[\u0D00-\u0D7F]/);
const mlYes = resolveUtterance("aano", malayalam);
assert.equal(mlYes.added.id, "onion");
assert.equal(malayalam.bill[0].total, 80);

const mlScript = resolveUtterance("സവാള", createSession());
assert.equal(mlScript.location.id, "onion");
assert.match(mlScript.say, /[\u0D00-\u0D7F]/);

const mlGuide = createSession();
const mlGuideReply = resolveUtterance("malayalam", mlGuide);
assert.equal(mlGuide.language, "ml");
assert.doesNotMatch(mlGuideReply.en, /don't have malayalam/i);

const pay = upiLink(80);
assert.match(pay, /am=80(&|$)/);
assert.match(pay, /^upi:\/\/pay\?/);
assert.equal(upiLink(0), "");

// Grams must convert to kg — never "500 kg".
const gramSession = createSession();
resolveUtterance("onion", gramSession);
const grams = resolveUtterance("500 grams", gramSession);
assert.match(grams.en, /0\.5 kg/i);
assert.doesNotMatch(grams.en, /500 kg/);
resolveUtterance("yes", gramSession);
assert.equal(gramSession.bill[0].amount, 0.5);
assert.equal(gramSession.bill[0].total, 20);

const totalAsk = createSession();
totalAsk.bill.push({ id: "onion", name: "Onion", amount: 1, unit: "kg", price: 40, total: 40, byWeight: true });
assert.match(resolveUtterance("what is the total", totalAsk).en, /Total 40/i);
assert.doesNotMatch(resolveUtterance("what is the total", totalAsk).en, /don't have total/i);

const clearSession = createSession();
clearSession.bill.push({ id: "onion", name: "Onion", amount: 1, unit: "kg", price: 40, total: 40, byWeight: true });
assert.match(resolveUtterance("clear bill", clearSession).en, /Cleared the bill/i);
assert.equal(clearSession.bill.length, 0);

const removeSession = createSession();
removeSession.bill.push({ id: "onion", name: "Onion", amount: 1, unit: "kg", price: 40, total: 40, byWeight: true });
removeSession.bill.push({ id: "banana", name: "Banana", amount: 1, unit: "kg", price: 48, total: 48, byWeight: true });
assert.match(resolveUtterance("remove onion", removeSession).en, /Banana/i);
assert.equal(removeSession.bill.length, 1);
assert.equal(removeSession.bill[0].id, "banana");

assert.doesNotMatch(resolveUtterance("who are you", createSession()).en, /don't have/i);
assert.match(resolveUtterance("who are you", createSession()).en, /item|store|bill|UPI/i);
assert.doesNotMatch(resolveUtterance("recommend something", createSession()).en, /don't have recommend/i);
assert.doesNotMatch(resolveUtterance("what's the cheapest", createSession()).en, /don't have cheapest/i);
assert.doesNotMatch(resolveUtterance("out of stock items", createSession()).en, /don't have stock/i);
assert.match(resolveUtterance("goodbye", createSession()).en, /No problem|grocery item/i);
assert.doesNotMatch(resolveUtterance("undefined", createSession()).en, /don't have undefined/i);
assert.doesNotMatch(resolveUtterance("start over", createSession()).en, /don't have over/i);
assert.match(resolveUtterance("start over", createSession()).en, /Cleared the bill/i);

// en-IN ASR often writes Tamil "paal" as Paul / pool / pearl.
const paulPacket = createSession();
const paulReply = resolveUtterance("Paul packet vaanganum", paulPacket);
assert.equal(paulPacket.language, "ta");
assert.equal(paulPacket.openParentId, "aavin");
assert.match(paulReply.en, /variants|Aavin milk/i);
assert.doesNotMatch(paulReply.en, /don't have/i);
const pool = createSession();
resolveUtterance("pool packet", pool);
assert.equal(pool.openParentId, "aavin");
assert.equal(pool.language, "ta");
assert.match(resolveUtterance("Paal packet vaanganum", createSession()).en, /Aavin milk|variants/i);

console.log("resolve checks passed");
