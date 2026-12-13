import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createSession, resolveUtterance, upiLink, normalizeUtterance, detectIntent, needsAssist, catalogCanAnswer, scoreResult, noteIfFinished, hearTone } from "./public/resolve.js";
import { noteLearned } from "./public/learned.js";
import { ENTRANCE, routePath, routeTo } from "./public/route.js";
import { createStepCounter, poseAt } from "./public/walk.js";
import { catalog, replaceCatalog } from "./public/catalog.js";
import { createBudget } from "./budget.js";

function atLeft() {
  const session = createSession();
  session.entrance = "left";
  return session;
}

const shopper = createSession();
const doorAsk = resolveUtterance("vengayam", shopper);
assert.match(doorAsk.en, /Left entrance or right entrance/);
assert.equal(shopper.pending.stage, "entrance");
const onion = resolveUtterance("left", shopper);
assert.equal(shopper.entrance, "left");
assert.match(onion.en, /Fresh produce/);
assert.match(onion.en, /bay 1/);
assert.match(onion.en, /How much/);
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

const onionRow = catalog.find((item) => item.id === "onion");
const onionStock = onionRow.stock;
onionRow.stock = 1;
const shortTrip = atLeft();
shortTrip.entrance = "left";
resolveUtterance("onion", shortTrip);
const refused = resolveUtterance("5 kg", shortTrip);
assert.equal(refused.added, null);
assert.equal(shortTrip.bill.length, 0);
assert.equal(shortTrip.pending.stage, "qty");
assert.match(refused.en, /Only 1 kg of Onion is left/);
onionRow.stock = 0;
const finishedAsk = atLeft();
finishedAsk.pending = { item: onionRow, stage: "qty", amount: null };
const finished = resolveUtterance("1 kg", finishedAsk);
assert.match(finished.en, /Onion is out of stock/);
assert.equal(finished.added, null);
assert.equal(finishedAsk.pending, null);
assert.equal(finishedAsk.bill.length, 0);
const told = noteIfFinished({ say: "Added to the bill.", en: "Added to the bill.", location: onionRow, added: { id: "onion" } }, onionRow, 0, "en");
assert.match(told.en, /Added to the bill\. Onion is out of stock/);
onionRow.stock = onionStock;

const stale = catalog.find((item) => item.id === "onion");
const held = atLeft();
held.queue = [stale];
held.pending = {
  item: catalog.find((item) => item.id === "britannia-bread"),
  stage: "bill",
  amount: 1,
};
replaceCatalog(catalog.map((item) => ({ ...item, stock: item.id === "onion" ? 0 : item.stock })));
const skipped = resolveUtterance("yes", held);
assert.match(skipped.en, /out of stock/i);
assert.equal(held.bill.some((line) => line.id === "onion"), false);
replaceCatalog(catalog.map((item) => ({ ...item, stock: item.id === "onion" ? onionStock : item.id === "britannia-bread" ? 12 : item.stock })));

const gone = resolveUtterance("I do not find papaya anywhere in the store", atLeft());
assert.match(gone.en, /out of stock/i);
assert.equal(gone.say, gone.en);
assert.equal(gone.added, null);
assert.equal(gone.location.id, "papaya");

const milk = atLeft();
milk.entrance = "left";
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

const papita = resolveUtterance("papita kahan hai", atLeft());
assert.equal(papita.location.id, "papaya");
assert.match(papita.say, /पपीता/);
assert.match(papita.en, /out of stock/i);

const tamater = resolveUtterance("tamater kahan hai", atLeft());
assert.equal(tamater.location.pinId, "tomato-country");
assert.match(tamater.say, /कौनसा/);

const confirm = atLeft();
confirm.language = "hi";
confirm.pending = {
  item: { id: "papaya", name: "Papaya", price: 40, unit: "kg", byWeight: true, section: "Vegetables", aisle: "1", side: "right", position: "halfway along" },
  stage: "bill",
  amount: 1,
};
const slang = atLeft();
slang.language = "ta";
slang.pending = {
  item: { id: "onion", name: "Onion", price: 40, unit: "kg", byWeight: true, section: "Vegetables", aisle: "1", side: "right", position: "near the entrance" },
  stage: "bill",
  amount: 1,
};
const addedSlang = resolveUtterance("billil serkavum", slang);
assert.equal(addedSlang.added.id, "onion");
assert.match(addedSlang.en, /Added to the bill/);
const slangAgain = atLeft();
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
const localYes = atLeft();
localYes.language = "ta";
localYes.pending = {
  item: { id: "onion", name: "Onion", price: 40, unit: "kg", byWeight: true, section: "Vegetables", aisle: "1", side: "right", position: "near the entrance" },
  stage: "bill",
  amount: 1,
};
assert.equal(resolveUtterance(normalizeUtterance("serthu vidunga da", "bill"), localYes).added.id, "onion");

const papayaRow = catalog.find((item) => item.id === "papaya");
const papayaStock = papayaRow.stock;
papayaRow.stock = 4;
const addedHindi = resolveUtterance("han, kripya ise bill mein jod den", confirm);
papayaRow.stock = papayaStock;
assert.equal(addedHindi.added.id, "papaya");
assert.match(addedHindi.en, /Added to the bill/);
assert.equal(confirm.bill.length, 1);

const hindi = resolveUtterance("doodh kahan hai", atLeft());
assert.equal(hindi.location.id, "aavin");
assert.match(hindi.en, /variants/i);
assert.match(hindi.say, /कौनसा/);

const list = atLeft();
const first = resolveUtterance("pappaali, thakkali, aavin paal", list);
assert.match(first.en, /out of stock/i);
assert.match(first.en, /variants/i);
assert.equal(first.added, null);
assert.equal(list.pending, null);
assert.equal(list.openParentId, "tomato");

const misheard = resolveUtterance("papali roman something", atLeft());
assert.equal(misheard.location.id, "papaya");
assert.equal(misheard.added, null);
assert.match(misheard.say, /பப்பாளி/);
assert.match(misheard.en, /out of stock/i);

const spoken = resolveUtterance(
  "Pappali romba nerama thedikittu iruken aana kedaiika maatingithu",
  atLeft(),
);
assert.equal(spoken.location.id, "papaya");
assert.match(spoken.say, /இல்லை/);
assert.match(spoken.en, /out of stock/i);

const missing = resolveUtterance("xyzzy", atLeft());
assert.match(missing.en, /not what this voice shopper is intended for/i);
assert.equal(missing.say, missing.en);
assert.match(resolveUtterance("laptop", atLeft()).en, /not what this voice shopper is intended for/i);
assert.match(resolveUtterance("laptop", atLeft()).en, /aisle, price, and stock/i);
assert.match(resolveUtterance("guava", atLeft()).en, /Guava is not present in the shop/i);

const mango = resolveUtterance("where is the mango", atLeft());
assert.equal(mango.location.id, "mango");
assert.match(mango.en, /fruits/);
assert.match(mango.en, /How much/);

const kannadaMango = atLeft();
const kannadaMangoReply = resolveUtterance("mavina hannu elli ide", kannadaMango);
assert.equal(kannadaMango.language, "kn");
assert.equal(kannadaMangoReply.location.id, "mango");
assert.match(kannadaMangoReply.say, /[\u0C80-\u0CFF]/);

const cheeseBlock = resolveUtterance("चीज़ कहाँ है", atLeft());
assert.equal(cheeseBlock.location.id, "cheese-block");
const cheeseSlices = resolveUtterance("चीज़ स्लाइस कहाँ है", atLeft());
assert.equal(cheeseSlices.location.id, "cheese-slices");
const creamCheese = resolveUtterance("क्रीम चीज़ कहाँ है", atLeft());
assert.equal(creamCheese.location.id, "cream-cheese");
const hindiBread = atLeft();
const breadReply = resolveUtterance("ब्रेड कहाँ है", hindiBread);
assert.equal(hindiBread.language, "hi");
assert.match(breadReply.en, /Britannia|Modern/);
const modernBread = resolveUtterance("modern bread", atLeft());
assert.equal(modernBread.location.id, "modern-bread");
const hindiShop = atLeft();
const shopList = resolveUtterance("दुकान में क्या क्या चीज़ें हैं", hindiShop);
assert.ok(shopList.shelf?.length >= 4);

const hindiMangoSession = atLeft();
const hindiMango = resolveUtterance("aam kahan hai", hindiMangoSession);
assert.equal(hindiMango.location.id, "mango");
assert.equal(hindiMangoSession.language, "hi");
assert.match(hindiMango.say, /[\u0900-\u097F]/);

const potato = resolveUtterance("aloo", atLeft());
assert.equal(potato.location.id, "potato");
assert.match(potato.en, /vegetables/);
const toor = resolveUtterance("toor dal", atLeft());
assert.equal(toor.location.id, "toor-dal");
assert.match(toor.en, /bay 3/);
const soap = resolveUtterance("sabun", atLeft());
assert.match(soap.en, /Lux|Lifebuoy/);
assert.equal(resolveUtterance("lux", atLeft()).location.id, "lux");
assert.match(resolveUtterance("lux", atLeft()).en, /\bF\b/);

assert.equal(resolveUtterance("breadfruit", atLeft()).location, null);
assert.match(resolveUtterance("breadfruit", atLeft()).en, /not present in the shop/i);
assert.equal(resolveUtterance("bandana", atLeft()).location, null);
assert.equal(resolveUtterance("panama", atLeft()).location, null);
assert.equal(resolveUtterance("breadboard", atLeft()).location, null);

const hungry = resolveUtterance("i am hungry", atLeft());
assert.equal(hungry.location, null);
assert.match(hungry.en, /not what this voice shopper is intended for/i);
const riceDespiteAm = resolveUtterance("i am looking for rice", atLeft());
assert.equal(riceDespiteAm.location.id, "rice");
const maggi = resolveUtterance("where is the maggi", atLeft());
assert.equal(maggi.location, null);
assert.match(maggi.en, /Maggi is not present/i);
const monster = resolveUtterance("monster energy drink", atLeft());
assert.equal(monster.location, null);
assert.match(monster.en, /Monster is not present/i);
const greenTea = resolveUtterance("green tea", atLeft());
assert.equal(greenTea.location, null);
assert.match(greenTea.en, /Green tea is not present/i);
assert.equal(resolveUtterance("energy drink", atLeft()).location.id, "red-bull");
assert.equal(resolveUtterance("tea", atLeft()).location.id, "taj-mahal");
assert.equal(resolveUtterance("aam", atLeft()).location.id, "mango");

const browse = resolveUtterance("what else do you have in store", atLeft());
assert.match(browse.en, /In this store we have/i);
assert.match(browse.en, /Banana/);
assert.match(browse.en, /Onion/);
assert.doesNotMatch(browse.en, /don't have what/i);
assert.ok(Array.isArray(browse.shelf));
assert.ok(browse.shelf.length >= 4);
assert.ok(browse.shelf.some((row) => row.id === "onion"));

const availableAsk = resolveUtterance("what are available in the store", atLeft());
assert.match(availableAsk.en, /In this store we have/i);
assert.ok(availableAsk.shelf?.length >= 4);

const availableHi = atLeft();
const availableHiReply = resolveUtterance("दुकान में क्या क्या है", availableHi);
assert.equal(availableHi.language, "hi");
assert.ok(availableHiReply.shelf?.length >= 4);
assert.match(availableHiReply.say, /[\u0900-\u097F]/);

for (const phrase of [
  "dukaan mein kya kya items hain",
  "store mein kaun kaun se items hain",
  "kya kya saman hai dukaan mein",
  "is dukaan mein kaunsi cheezein hain",
  "shop mein kya kya maujood hai",
  "what are the items present in the store",
]) {
  const shop = atLeft();
  resolveUtterance("vengayam", shop);
  const listed = resolveUtterance(phrase, shop);
  assert.ok(listed.shelf?.length >= 4, phrase);
  if (phrase.startsWith("what are")) {
    assert.equal(shop.language, "en", phrase);
  } else {
    assert.equal(shop.language, "hi", phrase);
    assert.match(listed.say, /[\u0900-\u097F]/, phrase);
  }
}
const telugu = atLeft();
const teluguReply = resolveUtterance("ullipaya ekkada undi", telugu);
assert.equal(telugu.language, "te");
assert.equal(teluguReply.location?.id, "onion");
assert.match(teluguReply.say, /[\u0C00-\u0C7F]/);

const kannada = atLeft();
const kannadaReply = resolveUtterance("eerulli elli ide", kannada);
assert.equal(kannada.language, "kn");
assert.equal(kannadaReply.location?.id, "onion");
assert.match(kannadaReply.say, /[\u0C80-\u0CFF]/);

const stillFind = atLeft();
const onionPlace = resolveUtterance("pyaaz kahan hai", stillFind);
assert.equal(stillFind.language, "hi");
assert.equal(onionPlace.location?.id, "onion");

const availableTaRoman = atLeft();
const availableTaReply = resolveUtterance("Enna Enna items irukku shop la", availableTaRoman);
assert.equal(availableTaRoman.language, "ta");
assert.ok(availableTaReply.shelf?.length >= 4);
assert.match(availableTaReply.say, /[\u0B80-\u0BFF]/);
assert.match(availableTaReply.en, /In this store we have/i);

// After Tamil, a clear English ask switches to English-only replies.
const switchToEn = atLeft();
resolveUtterance("vengayam", switchToEn);
assert.equal(switchToEn.language, "ta");
resolveUtterance("2 kg please", switchToEn);
assert.equal(switchToEn.language, "ta");
const enAsk = resolveUtterance("where is the banana", switchToEn);
assert.equal(switchToEn.language, "en");
assert.equal(enAsk.say, enAsk.en);
assert.doesNotMatch(enAsk.say, /[\u0B80-\u0BFF]/);

// After Tamil, a Hindi ask switches the reply to Hindi. A short yes stays Tamil.
const switchToHi = atLeft();
resolveUtterance("vengayam", switchToHi);
assert.equal(switchToHi.language, "ta");
resolveUtterance("yes", switchToHi);
assert.equal(switchToHi.language, "ta");
const hiAsk = resolveUtterance("pyaaz kahan hai", switchToHi);
assert.equal(switchToHi.language, "hi");
assert.match(hiAsk.say, /[\u0900-\u097F]/);
assert.doesNotMatch(hiAsk.say, /[\u0B80-\u0BFF]/);

const help = resolveUtterance("help", atLeft());
assert.match(help.en, /item|what is in the store/i);
assert.match(help.en, /onion|vengayam|pyaaz/i);

const hindiGuide = atLeft();
const hindiGuideReply = resolveUtterance("hindi", hindiGuide);
assert.doesNotMatch(hindiGuideReply.en, /don't have hindi/i);
assert.match(hindiGuideReply.en, /Speak an item|grocery|pyaaz|onion/i);
assert.equal(hindiGuide.language, "hi");
assert.match(hindiGuideReply.say, /[\u0900-\u097F]/);

const tamilGuide = atLeft();
const tamilGuideReply = resolveUtterance("speak tamil", tamilGuide);
assert.doesNotMatch(tamilGuideReply.en, /don't have tamil/i);
assert.equal(tamilGuide.language, "ta");
assert.match(tamilGuideReply.say, /[\u0B80-\u0BFF]/);

const englishGuide = resolveUtterance("can you speak hindi", atLeft());
assert.doesNotMatch(englishGuide.en, /don't have/i);
assert.match(englishGuide.en, /UPI|aisle|item/i);

const tamilScriptGuide = atLeft();
const tamilScriptReply = resolveUtterance("தமிழில் பேசு", tamilScriptGuide);
assert.doesNotMatch(tamilScriptReply.en, /don't have/i);
assert.equal(tamilScriptGuide.language, "ta");

const hindiScriptGuide = atLeft();
const hindiScriptReply = resolveUtterance("मुझे हिंदी में बताओ", hindiScriptGuide);
assert.doesNotMatch(hindiScriptReply.en, /don't have/i);
assert.equal(hindiScriptGuide.language, "hi");

const price = resolveUtterance("how much is onion", atLeft());
assert.match(price.en, /40 rupees/i);

const stock = resolveUtterance("do you have banana", atLeft());
assert.match(stock.en, /Yes/i);
assert.match(stock.en, /Banana/i);

const greet = resolveUtterance("hello", atLeft());
assert.match(greet.en, /Hi/i);

const billAsk = atLeft();
billAsk.bill.push({ id: "onion", name: "Onion", amount: 1, unit: "kg", price: 40, total: 40, byWeight: true });
const bill = resolveUtterance("what is on my bill", billAsk);
assert.match(bill.en, /Onion/);
assert.match(bill.en, /40/);

assert.equal(detectIntent("what else do you have in store", "what else do you have in store", [], atLeft()).intent, "browse");

const emptyAsk = resolveUtterance("please", atLeft());
assert.match(emptyAsk.en, /again|didn't catch|intended for/i);

const mishearTranslate = resolveUtterance("translate", atLeft());
assert.doesNotMatch(mishearTranslate.en, /don't have translate/i);
assert.match(mishearTranslate.en, /didn't catch|intended for|onion|milk/i);

const mishearElse = resolveUtterance("else", atLeft());
assert.doesNotMatch(mishearElse.en, /don't have else/i);
assert.match(mishearElse.en, /In this store we have|didn't catch|intended for/i);

const mishearThanks = resolveUtterance("thank you", atLeft());
assert.doesNotMatch(mishearThanks.en, /don't have/i);
assert.match(mishearThanks.en, /No problem|item name|onion/i);

const englishOnion = resolveUtterance("where is the onion", atLeft());
assert.equal(englishOnion.location.id, "onion");
assert.equal(englishOnion.say, englishOnion.en);
assert.match(englishOnion.en, /How much/);
assert.doesNotMatch(englishOnion.say, /[\u0B80-\u0BFF\u0900-\u097F]/);

const banana = resolveUtterance("banana", atLeft());
assert.equal(banana.location.id, "banana");
assert.match(banana.en, /How much/);
assert.match(banana.en, /fruits/);
assert.match(banana.en, /bay 1/);
assert.equal(banana.say, banana.en);

const vazhai = resolveUtterance("vazhai pazham", atLeft());
assert.equal(vazhai.location.id, "banana");
assert.match(vazhai.say, /வாழை/);

const kela = resolveUtterance("kela kahan hai", atLeft());
assert.equal(kela.location.id, "banana");
assert.match(kela.say, /केला/);

const malayalam = atLeft();
const savala = resolveUtterance("savala evide", malayalam);
assert.equal(malayalam.language, "ml");
assert.equal(savala.location.id, "onion");
assert.match(savala.say, /[\u0D00-\u0D7F]/);
assert.match(savala.en, /Onion|Fresh produce|bay 1/i);
const mlQty = resolveUtterance("randu kilo", malayalam);
assert.match(mlQty.en, /Add it to the bill/);
assert.match(mlQty.say, /[\u0D00-\u0D7F]/);
const mlYes = resolveUtterance("aano", malayalam);
assert.equal(mlYes.added.id, "onion");
assert.equal(malayalam.bill[0].total, 80);

const mlScript = resolveUtterance("സവാള", atLeft());
assert.equal(mlScript.location.id, "onion");
assert.match(mlScript.say, /[\u0D00-\u0D7F]/);

const mlGuide = atLeft();
const mlGuideReply = resolveUtterance("malayalam", mlGuide);
assert.equal(mlGuide.language, "ml");
assert.doesNotMatch(mlGuideReply.en, /don't have malayalam/i);

const pay = upiLink(80, "9884280622@yapl", "Voice shopper");
assert.match(pay, /am=80\.00(&|$)/);
assert.match(pay, /^upi:\/\/pay\?/);
assert.match(pay, /pa=9884280622@yapl/);
assert.equal(upiLink(0, "9884280622@yapl"), "");
assert.equal(upiLink(80, ""), "");
assert.equal(upiLink(80), "");
const longPayee = upiLink(80, "9884280622@yapl", "A".repeat(40));
assert.ok(longPayee.length <= 80);
assert.doesNotMatch(longPayee, /pn=/);

const paidTrip = atLeft();
paidTrip.bill = [{ id: "onion", name: "Onion", amount: 1, unit: "kg", price: 40, total: 40, sold: true, saleId: "sale", lineId: "line" }];
const paid = resolveUtterance("I paid", paidTrip);
assert.equal(paid.pay, true);
assert.notEqual(paid.settled, true);
assert.equal(paidTrip.bill.length, 1);
assert.notEqual(resolveUtterance("paid", atLeft()).pay, true);
const stillOpen = atLeft();
stillOpen.bill = [{ id: "onion", name: "Onion", amount: 1, unit: "kg", price: 40, total: 40 }];
const cleared = resolveUtterance("clear the bill", stillOpen);
assert.notEqual(cleared.settled, true);
assert.equal(stillOpen.bill.length, 0);
const done = atLeft();
done.bill = [{ id: "onion", name: "Onion", amount: 1, unit: "kg", price: 40, total: 40 }];
assert.equal(resolveUtterance("payment done", done).pay, true);
assert.equal(done.bill.length, 1);
assert.equal(resolveUtterance("pay", done).pay, true);
assert.equal(resolveUtterance("yes", done).pay, true);

// Grams must convert to kg — never "500 kg".
const gramSession = atLeft();
resolveUtterance("onion", gramSession);
const grams = resolveUtterance("500 grams", gramSession);
assert.match(grams.en, /0\.5 kg/i);
assert.doesNotMatch(grams.en, /500 kg/);
resolveUtterance("yes", gramSession);
assert.equal(gramSession.bill[0].amount, 0.5);
assert.equal(gramSession.bill[0].total, 20);

const totalAsk = atLeft();
totalAsk.bill.push({ id: "onion", name: "Onion", amount: 1, unit: "kg", price: 40, total: 40, byWeight: true });
assert.match(resolveUtterance("what is the total", totalAsk).en, /Total 40/i);
assert.doesNotMatch(resolveUtterance("what is the total", totalAsk).en, /don't have total/i);

const clearSession = atLeft();
clearSession.bill.push({ id: "onion", name: "Onion", amount: 1, unit: "kg", price: 40, total: 40, byWeight: true });
assert.match(resolveUtterance("clear bill", clearSession).en, /Cleared the bill/i);
assert.equal(clearSession.bill.length, 0);

const removeSession = atLeft();
removeSession.bill.push({ id: "onion", name: "Onion", amount: 1, unit: "kg", price: 40, total: 40, byWeight: true });
removeSession.bill.push({ id: "banana", name: "Banana", amount: 1, unit: "kg", price: 48, total: 48, byWeight: true });
assert.match(resolveUtterance("remove onion", removeSession).en, /Banana/i);
assert.equal(removeSession.bill.length, 1);
assert.equal(removeSession.bill[0].id, "banana");

assert.doesNotMatch(resolveUtterance("who are you", atLeft()).en, /don't have/i);
assert.match(resolveUtterance("who are you", atLeft()).en, /item|store|bill|UPI/i);
assert.doesNotMatch(resolveUtterance("recommend something", atLeft()).en, /don't have recommend/i);
assert.doesNotMatch(resolveUtterance("what's the cheapest", atLeft()).en, /don't have cheapest/i);
assert.doesNotMatch(resolveUtterance("out of stock items", atLeft()).en, /don't have stock/i);
assert.match(resolveUtterance("goodbye", atLeft()).en, /No problem|grocery item/i);
assert.doesNotMatch(resolveUtterance("undefined", atLeft()).en, /don't have undefined/i);
assert.doesNotMatch(resolveUtterance("start over", atLeft()).en, /don't have over/i);
assert.match(resolveUtterance("start over", atLeft()).en, /Cleared the bill/i);

// en-IN ASR often writes Tamil "paal" as Paul / pool / pearl.
const paulPacket = atLeft();
const paulReply = resolveUtterance("Paul packet vaanganum", paulPacket);
assert.equal(paulPacket.language, "ta");
assert.equal(paulPacket.openParentId, "aavin");
assert.match(paulReply.en, /variants|Aavin milk/i);
assert.doesNotMatch(paulReply.en, /don't have/i);
const pool = atLeft();
resolveUtterance("pool packet", pool);
assert.equal(pool.openParentId, "aavin");
assert.equal(pool.language, "ta");
assert.match(resolveUtterance("Paal packet vaanganum", atLeft()).en, /Aavin milk|variants/i);

const repeatYes = atLeft();
resolveUtterance("onion", repeatYes);
resolveUtterance("1 kg", repeatYes);
resolveUtterance("yes", repeatYes);
assert.equal(repeatYes.bill.length, 1);
resolveUtterance("yes", repeatYes);
assert.equal(repeatYes.bill.length, 1);

const limits = { geminiDaily: 1, grokDaily: 1, assistBurst: 2, assistDaily: 2, speechBurst: 1 };
const clock = { t: Date.parse("2026-12-05T00:00:00Z") };
const budget = createBudget(limits, () => clock.t);
assert.equal(budget.takeAssist("shopper"), true);
assert.equal(budget.takeProvider("gemini"), true);
assert.equal(budget.takeProvider("gemini"), false);
assert.equal(budget.snapshot().gemini.used, 1);
assert.equal(budget.takeSpeech("shopper"), true);
assert.equal(budget.takeSpeech("shopper"), false);
assert.equal(budget.takeAssist("shopper"), true);
assert.equal(budget.takeAssist("shopper"), false);
assert.equal(budget.takeLogin("shopper"), true);
assert.equal(budget.takeMove("shopper"), true);
clock.t += 24 * 60 * 60 * 1000;
assert.equal(budget.snapshot().gemini.used, 0);
assert.equal(budget.takeSpeech("shopper"), true);
const mangoAsk = resolveUtterance("where is the mango", atLeft());
assert.equal(catalogCanAnswer(mangoAsk, scoreResult(mangoAsk, "find")), true);
const missingGuava = resolveUtterance("guava", atLeft());
assert.equal(catalogCanAnswer(missingGuava, scoreResult(missingGuava, "find")), true);
const noise = resolveUtterance("asdf", atLeft());
assert.equal(catalogCanAnswer(noise, scoreResult(noise, "find")), false);

assert.match(resolveUtterance("missing: dragonfruit", atLeft()).en, /Dragonfruit is not present in the shop/i);
noteLearned("rambutan", "missing: rambutan");
assert.match(resolveUtterance("rambutan", atLeft()).en, /Rambutan is not present in the shop/i);
assert.equal(hearTone("please where is the onion"), "polite");
assert.match(resolveUtterance("please where is the onion", atLeft()).en, /^Of course\./);
assert.match(resolveUtterance("jaldi onion dikhao", atLeft()).en, /^Right away\./);
assert.match(resolveUtterance("not an item", atLeft()).en, /not what this voice shopper is intended for/i);

const milkThenOnion = atLeft();
resolveUtterance("milk", milkThenOnion);
assert.equal(milkThenOnion.openParentId, "aavin");
const onionInstead = resolveUtterance("onion", milkThenOnion);
assert.equal(milkThenOnion.openParentId, null);
assert.equal(onionInstead.location.id, "onion");
assert.equal(milkThenOnion.pending.item.id, "onion");
const milkThenStandard = atLeft();
resolveUtterance("milk", milkThenStandard);
assert.equal(resolveUtterance("standard", milkThenStandard).location.id, "aavin-standard");
const beverages = resolveUtterance("where can I find beverages", atLeft());
assert.equal(beverages.location.zoneId, "C");
assert.match(beverages.en, /Beverages is aisle C/);
assert.equal(beverages.added, null);
const freshBeverages = createSession();
const bevDoor = resolveUtterance("where can I find beverages", freshBeverages);
assert.match(bevDoor.en, /Left entrance or right entrance/);
assert.equal(freshBeverages.pending.stage, "entrance");
assert.equal(freshBeverages.pending.resume, "category");
assert.equal(bevDoor.location, null);
const bevRouted = resolveUtterance("left", freshBeverages);
assert.match(bevRouted.en, /Starting from the left entrance/);
assert.match(bevRouted.en, /Beverages is aisle C/);
assert.equal(bevRouted.location.zoneId, "C");
const freshOral = createSession();
const oralDoor = resolveUtterance("where is oral care", freshOral);
assert.match(oralDoor.en, /Left entrance or right entrance/);
assert.equal(freshOral.pending.resume, "category");
const oralRoute = resolveUtterance("right", freshOral);
assert.match(oralRoute.en, /Starting from the right entrance/);
assert.match(oralRoute.en, /Oral [Cc]are is in Personal Care, aisle F, bay 2/);
assert.equal(oralRoute.location.pinId, "colgate");
assert.equal(resolveUtterance("where is the snacks category", atLeft()).location.zoneId, "D");
assert.equal(resolveUtterance("where can I find dairy", atLeft()).location.zoneId, "dairy");
assert.equal(resolveUtterance("where is fresh produce", atLeft()).location.zoneId, "produce");
assert.equal(resolveUtterance("where can I find personal care", atLeft()).location.zoneId, "F");
const oralKnown = resolveUtterance("where is oral care", atLeft());
assert.match(oralKnown.en, /Oral [Cc]are is in Personal Care, aisle F, bay 2/);
assert.equal(oralKnown.location.bay, 2);
assert.equal(oralRoute.fromEntrance, true);
assert.match(resolveUtterance("where can I find the category", atLeft()).en, /General Groceries, aisle A/);
assert.equal(resolveUtterance("where can I find onion", atLeft()).location.id, "onion");
const drinkZone = routeTo(beverages.location, { x: 48, y: 456 });
assert.equal(drinkZone.sectionId, "C");
assert.ok(drinkZone.points.length >= 2);
const doorPick = createSession();
resolveUtterance("onion", doorPick);
const leftDoor = resolveUtterance("left entrance", doorPick);
assert.equal(leftDoor.location.id, "onion");
assert.equal(doorPick.entrance, "left");
assert.match(leftDoor.en, /How much/);
assert.equal(leftDoor.fromEntrance, true);
const leftOne = createSession();
resolveUtterance("onion", leftOne);
const leftSide = resolveUtterance("the left one", leftOne);
assert.equal(leftOne.entrance, "left");
assert.equal(leftOne.pending.stage, "qty");
assert.match(leftSide.en, /How much/);
const rightPlease = createSession();
resolveUtterance("rice", rightPlease);
assert.match(resolveUtterance("right side please", rightPlease).en, /How much/);
assert.equal(rightPlease.pending.stage, "qty");
const keptDoor = createSession();
resolveUtterance("onion", keptDoor);
const strippedDoor = resolveUtterance("from the entrance", keptDoor);
assert.equal(keptDoor.pending.item.id, "onion");
assert.equal(strippedDoor.location.id, "onion");
const doorThenRice = createSession();
resolveUtterance("onion", doorThenRice);
const riceInstead = resolveUtterance("rice", doorThenRice);
assert.equal(doorThenRice.pending.item.id, "rice");
assert.equal(riceInstead.location.id, "rice");
assert.match(resolveUtterance("left", doorThenRice).en, /Rice/);
const dropRoute = atLeft();
resolveUtterance("onion", dropRoute);
const resetDoor = resolveUtterance("start from the entrance", dropRoute);
assert.equal(resetDoor.location, null);
assert.equal(resetDoor.fromEntrance, true);
assert.equal(dropRoute.pending, null);
const listedThenPepsi = atLeft();
resolveUtterance("onion and rice", listedThenPepsi);
assert.equal(resolveUtterance("pepsi", listedThenPepsi).location.id, "pepsi");

const attaWeather = atLeft();
resolveUtterance("atta", attaWeather);
const weatherDuringQty = resolveUtterance("what is the weather", attaWeather);
assert.equal(attaWeather.pending, null);
assert.match(weatherDuringQty.en, /not what this voice shopper is intended for/i);
const attaNoise = atLeft();
resolveUtterance("atta", attaNoise);
resolveUtterance("asdf", attaNoise);
assert.equal(attaNoise.pending.item.id, "atta");
const breadBrand = atLeft();
resolveUtterance("bread", breadBrand);
assert.equal(resolveUtterance("britannia", breadBrand).location.id, "britannia-bread");
const milkGuava = atLeft();
resolveUtterance("milk", milkGuava);
resolveUtterance("guava", milkGuava);
assert.equal(milkGuava.openParentId, null);
assert.equal(needsAssist(10, { en: "Say the item again." }, "onion"), true);
assert.equal(needsAssist(24, { en: "Give me an item name to start with, like onion, milk, or rice." }, "asdf"), true);
assert.equal(needsAssist(50, { en: "Onion is in Vegetables. How much do you need?" }, "onion"), false);

const budgetFile = path.join(os.tmpdir(), `voice-shopper-budget-${process.pid}.json`);
const savedClock = Date.parse("2026-12-05T03:00:00Z");
const firstBudget = createBudget(limits, () => savedClock, budgetFile);
assert.equal(firstBudget.takeProvider("grok"), true);
const restoredBudget = createBudget(limits, () => savedClock, budgetFile);
assert.equal(restoredBudget.snapshot().grok.used, 1);
fs.rmSync(budgetFile, { force: true });

const family = [
  { id: "kefir", parentId: null, name: "Kefir", aliases: ["kefir"], variant: null, section: "Dairy", aisle: "4", side: "left", position: "front", price: null, unit: "pack", byWeight: false, stock: null },
  { id: "kefir-milky", parentId: "kefir", name: "Milky Mist", aliases: ["milky mist"], variant: null, section: "Dairy", aisle: "4", side: "left", position: "front", price: null, unit: "pack", byWeight: false, stock: null },
  { id: "kefir-plain", parentId: "kefir-milky", name: "Milky Mist plain", aliases: ["plain"], variant: "plain", section: "Dairy", aisle: "4", side: "left", position: "front", price: 40, unit: "pack", byWeight: false, stock: 10 },
  { id: "kefir-low", parentId: "kefir-milky", name: "Milky Mist low fat", aliases: ["low fat"], variant: "low fat", section: "Dairy", aisle: "4", side: "left", position: "front", price: 45, unit: "pack", byWeight: false, stock: 8 },
];
catalog.push(...family);
const curd = atLeft();
const curdAsk = resolveUtterance("kefir", curd);
assert.equal(curd.openParentId, "kefir-milky");
assert.match(curdAsk.en, /plain/);
assert.match(curdAsk.en, /low fat/);
assert.equal(resolveUtterance("plain", curd).location.id, "kefir-plain");
for (const row of family) {
  const index = catalog.findIndex((item) => item.id === row.id);
  if (index >= 0) catalog.splice(index, 1);
}
assert.equal(catalog.some((item) => item.id === "aavin" && item.parentId === "milk"), true);

const onionItem = catalog.find((item) => item.id === "onion");
const riceItem = catalog.find((item) => item.id === "rice");
const onionRoute = routeTo(onionItem);
assert.deepEqual(onionRoute.points[0], ENTRANCE);
assert.ok(onionRoute.points.length >= 2);
for (let i = 1; i < onionRoute.points.length; i += 1) {
  const prev = onionRoute.points[i - 1];
  const next = onionRoute.points[i];
  assert.ok(prev[0] === next[0] || prev[1] === next[1]);
}
const riceFromOnion = routeTo(riceItem, { x: onionRoute.x, y: onionRoute.y });
assert.deepEqual(riceFromOnion.points[0], [onionRoute.x, onionRoute.y]);
assert.notEqual(riceFromOnion.x, onionRoute.x);
assert.deepEqual(routeTo(riceItem).points[0], ENTRANCE);
assert.equal(routeTo({ ...onionItem, stock: 0 }), null);
assert.match(routePath(onionRoute.points), new RegExp(`^M${ENTRANCE[0]} ${ENTRANCE[1]}`));
const firstPose = poseAt(onionRoute.points, 0);
assert.equal(firstPose.x, ENTRANCE[0]);
const laterPose = poseAt(onionRoute.points, 40);
assert.ok(laterPose.x !== firstPose.x || laterPose.y !== firstPose.y);
const counter = createStepCounter();
assert.equal(counter.push(9.8, 0), false);
assert.equal(counter.push(14, 400), true);
assert.equal(counter.push(14, 500), false);
assert.equal(counter.push(9, 800), false);
assert.equal(counter.push(15, 1200), true);
const tamilPepsi = createSession();
const tamilDoor = resolveUtterance("Enakku pepsi vanganum", tamilPepsi);
assert.equal(tamilPepsi.language, "ta");
assert.notEqual(tamilDoor.say, tamilDoor.en);
resolveUtterance("right", tamilPepsi);
const tamilPick = resolveUtterance("enakku pepsi vangnum", tamilPepsi);
assert.equal(tamilPepsi.language, "ta");
assert.equal(tamilPick.location.id, "pepsi");
assert.notEqual(tamilPick.say, tamilPick.en);
assert.match(tamilPick.en, /Soft drink/);
const colaAsk = resolveUtterance("cola", atLeft());
assert.match(colaAsk.en, /Pepsi/);
assert.match(colaAsk.en, /Coca-Cola/);
assert.match(colaAsk.en, /Red Bull/);
assert.equal(colaAsk.location.pinId, "pepsi");
assert.equal(routeTo(colaAsk.location, { x: 48, y: 456 }).sectionId, "C");
const pepsi = resolveUtterance("where can I get a pepsi", atLeft());
assert.equal(pepsi.location.id, "pepsi");
assert.match(pepsi.en, /Soft drink/);
assert.match(pepsi.en, /Beverages/);
const bull = resolveUtterance("redbull", atLeft());
assert.equal(bull.location.id, "red-bull");
assert.match(bull.en, /Soft drink/);
assert.match(bull.en, /Beverages/);
const coke = resolveUtterance("coke", atLeft());
assert.equal(coke.location.id, "coca-cola");
const juiceAsk = resolveUtterance("juice", atLeft());
assert.match(juiceAsk.en, /Maaza/);
assert.match(juiceAsk.en, /Slice/);
assert.match(juiceAsk.en, /Fanta/);
const maaza = resolveUtterance("maaza", atLeft());
assert.equal(maaza.location.id, "maaza");
const coffeeAsk = resolveUtterance("coffee", atLeft());
assert.match(coffeeAsk.en, /Bru/);
assert.match(coffeeAsk.en, /Sunrise/);
const bru = resolveUtterance("bru", atLeft());
assert.equal(bru.location.id, "bru");
const taj = resolveUtterance("taj mahal", atLeft());
assert.equal(taj.location.id, "taj-mahal");
const chai = resolveUtterance("chai", atLeft());
assert.equal(chai.location.id, "taj-mahal");
const biscuitAsk = resolveUtterance("biscuit", atLeft());
assert.match(biscuitAsk.en, /Parle-G/);
assert.match(biscuitAsk.en, /Good Day/);
assert.equal(resolveUtterance("parle g", atLeft()).location.id, "parle-g");
const colgate = resolveUtterance("colgate", atLeft());
assert.equal(colgate.location.id, "colgate");
const lays = resolveUtterance("lays", atLeft());
assert.equal(lays.location.id, "lays");
const fortune = resolveUtterance("fortune oil", atLeft());
assert.equal(fortune.location.id, "fortune-oil");
const surf = resolveUtterance("surf excel", atLeft());
assert.equal(surf.location.id, "surf-excel");
const bisleri = resolveUtterance("bisleri", atLeft());
assert.equal(bisleri.location.id, "bisleri");
const here = resolveUtterance("I'm at staples", atLeft());
assert.equal(here.here.name, "staples");
assert.equal(here.location, null);
const walked = createSession();
resolveUtterance("onion", walked);
const resetMap = resolveUtterance("start from the entrance", walked);
assert.equal(resetMap.fromEntrance, true);
assert.equal(walked.pending.stage, "entrance");
const fromRight = resolveUtterance("right", walked);
assert.equal(walked.entrance, "right");
assert.match(fromRight.en, /right entrance/);
const rightRoute = routeTo(riceItem, { x: 968, y: 590 });
assert.deepEqual(rightRoute.points[0], [968, 590]);
assert.notEqual(resolveUtterance("near the entrance", atLeft()).fromEntrance, true);
console.log("resolve checks passed");
await import("./route-test.mjs");
await import("./services/admin-test.mjs");
