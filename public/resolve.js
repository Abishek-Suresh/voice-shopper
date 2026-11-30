import { catalog, childrenOf, sellable } from "./catalog.js";

const fillers = [
  "naan", "romba", "nerama", "thedikittu", "iruken", "aana", "kandu",
  "pidika", "mudiyala", "please", "kahan", "hai", "chahiye", "ek",
  "i", "have", "been", "looking", "for", "cannot", "find", "it",
  "the", "and", "a", "an", "me", "my", "some", "any", "anywhere",
  "store", "shop", "aisle", "here", "there", "now", "just", "also",
  "mujhe", "mere", "ko", "do", "den", "dena", "ise", "ye", "woh",
  "enna", "ethu", "evlo", "iruku", "irukku", "venum", "venu", "da", "di",
  "something", "somewhere", "really", "very", "still", "not", "dont", "don't",
];

function clean(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[“”"'.?,!]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function languageOf(text) {
  const value = clean(text);
  if (/[\u0B80-\u0BFF]/.test(value)) return "ta";
  if (/[\u0900-\u097F]/.test(value)) return "hi";
  // "aam kahan hai" is Hindi mango, not Tamil yes (aam/ஆம்).
  if (/\b(kahan|kaha)\b/.test(value) && /\b(aam|pyaaz|pyaz|piyaz|doodh|dudh|papita|tamatar|tamater|kela|kele|chawal|chaval)\b/.test(value)) {
    return "hi";
  }
  if (/\b(paal|pal|pappaali|papaali|pappali|papali|thakkali|thakali|vengayam|arisi|vazhai|vaazhai|vazhaipazham|vaazhaipazham|naan|nerama|romba|roman|thedikittu|kedaiika|maatingithu|serkavum|serthudunga|serthunga|serthu|vidunga|venda|vendam|illa|illai|aam|ama|rendu|onnu|moonu|arai|billil|pannunga|podunga|enn|ethu|evlo|venum)\b/.test(value)) {
    return "ta";
  }
  if (/\b(doodh|dudh|dhood|papita|papeeta|tamatar|tamater|pyaaz|pyaz|piyaz|chawal|chaval|kela|kele|kahan|kaha|chahiye|haan|han|nahi|nahin|mujhe|kripya|jod|jodo|kitna|kitni)\b/.test(value)) {
    return "hi";
  }
  return "en";
}

export function hear(text) {
  let value = clean(text);
  value = value
    .replace(/\bi (do )?not find\b/g, " ")
    .replace(/\bi (can'?t|cannot) find\b/g, " ")
    .replace(/\b(where is|where are|looking for|i need|i want|show me|get me)\b/g, " ")
    .replace(/\b(kahan|kaha)\s+(hai|he|ho)\b/g, " ")
    .replace(/\b(chahiye|mila|mil|nahi mil)\b/g, " ")
    .replace(/\b(kedaiika|kedaikka|maatingithu|thedikittu|iruken)\b/g, " ")
    .replace(/\b(doodh|dudh|dhood|dood)\b/g, "doodh")
    .replace(/\b(papeeta|papitaa)\b/g, "papita")
    .replace(/\b(tamater|tamaatar)\b/g, "tamatar")
    .replace(/\b(pyaz|piyaz|piaaz|piyaaz)\b/g, "pyaaz")
    .replace(/\bchaval\b/g, "chawal")
    .replace(/\b(onion|onions)\b/g, "onion")
    .replace(/\b(tomato|tomatoes)\b/g, "tomato")
    .replace(/\b(papayas?)\b/g, "papaya")
    .replace(/\b(bananas?)\b/g, "banana")
    .replace(/\b(vazhai\s*pazham|vaazhai\s*pazham|vazhaipazham|vaazhaipazham)\b/g, "vazhai")
    .replace(/\bkele\b/g, "kela")
    .replace(/\b(breads?)\b/g, "bread")
    .replace(/\s+/g, " ")
    .trim();
  if (/\b(kahan|kaha|hai|chahiye)\b/.test(value)) value = value.replace(/\bdude\b/g, "doodh");
  return value;
}

function fold(text) {
  return clean(text)
    .replace(/\bromaan\b/g, "romba")
    .replace(/\broman\b/g, "romba")
    .replace(/aa/g, "a")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/ii/g, "i")
    .replace(/uu/g, "u")
    .replace(/(.)\1+/g, "$1");
}

function sortedAliases() {
  const rows = [];
  for (const item of catalog) {
    for (const alias of item.aliases) {
      rows.push({ alias: fold(alias), item });
    }
  }
  rows.sort((a, b) => b.alias.length - a.alias.length);
  return rows;
}

const aliasIndex = sortedAliases();

function editDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = i - 1;
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cur = row[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + cost);
      prev = cur;
    }
  }
  return row[b.length];
}

function findHits(text) {
  const folded = fold(text);
  const tokens = folded.split(" ").filter(Boolean);
  const hits = [];
  const seen = new Set();
  const push = (item) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    hits.push(item);
  };
  for (let i = 0; i < tokens.length; i += 1) {
    let best = null;
    for (const row of aliasIndex) {
      const parts = row.alias.split(" ").filter(Boolean);
      if (!parts.length || i + parts.length > tokens.length) continue;
      const slice = tokens.slice(i, i + parts.length).join(" ");
      if (slice === row.alias && (!best || parts.length > best.parts)) {
        best = { item: row.item, parts: parts.length };
      }
    }
    if (best) {
      push(best.item);
      i += best.parts - 1;
    }
  }
  if (hits.length) return hits;
  // Whole-token containment only — never "bread" inside "breadfruit".
  const padded = ` ${folded} `;
  for (const row of aliasIndex) {
    if (row.alias.length < 4) continue;
    if (padded.includes(` ${row.alias} `)) push(row.item);
  }
  if (hits.length) return hits;
  for (const token of tokens) {
    if (token.length < 4 || fillers.includes(token)) continue;
    let best = null;
    const sound = softSound(token);
    for (const row of aliasIndex) {
      const parts = row.alias.split(" ").filter(Boolean);
      if (parts.length !== 1) continue;
      const alias = parts[0];
      if (alias.length < 4) continue;
      if (alias[0] !== token[0]) continue;
      if (Math.abs(alias.length - token.length) > 1) continue;
      const distance = editDistance(token, alias);
      const soundDistance = editDistance(sound, softSound(alias));
      // Substitution-only typos (same length, 1 edit) or exact softSound match.
      // Blocks bandana→banana and panama→papaya while keeping papali-style folds.
      const sameLengthTypo = token.length === alias.length && distance === 1;
      const softExact = soundDistance === 0 && Math.abs(token.length - alias.length) <= 1;
      const score = Math.min(distance, soundDistance);
      if ((sameLengthTypo || softExact) && score <= 1 && (!best || score < best.distance)) {
        best = { item: row.item, distance: score };
      }
    }
    if (best) push(best.item);
  }
  return hits;
}

export function normalizeUtterance(text, stage) {
  const value = hear(text);
  if (stage === "bill") {
    if (mangledBillYes(value) || mangledBillYes(text)) return "yes";
    if (isNo(value)) return "no";
    return value;
  }
  if (stage === "qty") {
    const amount = spokenAmount(value);
    if (amount != null) return String(amount);
    return value;
  }
  if (stage === "variant") {
    const folded = fold(value);
    if (/\b(standard|regular|satharan|sadharan)\b/.test(folded)) return "standard";
    if (/\b(toned|full\s*toned)\b/.test(folded)) return "toned";
    if (/\b(slim|fat\s*free)\b/.test(folded)) return "slim";
    if (/\b(country|natu|nattu|naatu|desi)\b/.test(folded)) return "country";
    if (/\b(bangalore|bengaluru)\b/.test(folded)) return "bangalore";
  }
  return value;
}

const amountWords = {
  one: 1, oru: 1, onnu: 1, ek: 1, "ஒன்று": 1, "ஒன்னு": 1,
  two: 2, rendu: 2, do: 2, "இரண்டு": 2,
  three: 3, moonu: 3, teen: 3, "மூன்று": 3,
  four: 4, naalu: 4, char: 4,
  five: 5, anju: 5, paanch: 5, panch: 5,
  half: 0.5, arai: 0.5, aadha: 0.5, "அரை": 0.5,
};

function spokenAmount(text) {
  const digits = clean(text).match(/\b(\d+(?:\.\d+)?)\s*(kg|kilo|litre|liter|l|pack)?\b/);
  if (digits) return Number(digits[1]);
  const folded = fold(text);
  for (const [word, amount] of Object.entries(amountWords)) {
    const token = /[\u0B80-\u0BFF]/.test(word) ? word : fold(word);
    if (new RegExp(`(?:^|\\s)${token}(?:\\s|$)`).test(/[\u0B80-\u0BFF]/.test(word) ? clean(text) : folded)) {
      return amount;
    }
  }
  return null;
}

function hears(text, words) {
  const folded = fold(text);
  const raw = clean(text);
  return words.some((word) => {
    const token = /[\u0B80-\u0BFF\u0900-\u097F]/.test(word) ? word : fold(word);
    const haystack = /[\u0B80-\u0BFF\u0900-\u097F]/.test(word) ? raw : folded;
    return new RegExp(`(?:^|\\s)${token}(?:\\s|$)`).test(haystack);
  });
}

function softSound(text) {
  return fold(text)
    .replace(/th/g, "t")
    .replace(/dh/g, "d")
    .replace(/zh/g, "l")
    .replace(/\s+/g, "");
}

function phonate(text) {
  return softSound(text)
    .replace(/\b(bilil|billil|bill|bil|pil)\b/g, "bill")
    .replace(/[aeiou]+/g, "a")
    .replace(/(.)\1+/g, "$1");
}

function closeTo(a, b) {
  const allowed = b.length <= 4 ? 1 : b.length <= 8 ? 2 : 3;
  return editDistance(a, b) <= allowed;
}

function isYes(text) {
  if (hears(text, [
    "yes", "yeah", "yep", "ok", "okay", "add",
    "haan", "han", "ji", "jod", "jodo", "kripya",
    "aam", "ama", "sari", "seri",
    "serkavum", "serkavam", "serkava", "serka",
    "serthudunga", "serthudu", "serthunga", "serthutinga", "sethudunga", "sethudu",
    "serthu", "vidunga", "pannunga", "podunga",
    "billil serkavum", "billil serthudunga",
    "ஆமா", "ஆம்", "சரி", "சேர்க்கவும்", "சேர்த்துடுங்க", "சேர்த்துடு",
    "हाँ", "हां", "जी", "जोड़",
  ])) return true;
  const folded = fold(text);
  if (/\b(serth|serk|seth|jod|add|haan|han|aam|ama|seri|sari|kripya|please)\b/.test(folded)
    || /bill.*(ser|add|jod|pann|pod)/.test(folded)
    || /(ser|add|jod).*(bill|pil)/.test(folded)) {
    return true;
  }
  // ASR often crushes Tamil bill slang into one English-looking blob. Match meaning fuzzily.
  const compact = phonate(text);
  const seeds = [
    "yes", "haan", "aam", "seri", "add", "jod",
    "sarkavam", "sartadanga", "satadanga", "sartadu", "satadu",
    "billsarkavam", "billsartadanga", "billsatadanga",
    "vidanga", "pananga", "podanga",
  ].map(phonate);
  if (seeds.some((seed) => closeTo(compact, seed))) return true;
  const stripped = compact.replace(/^bil+/, "");
  if (stripped.length >= 5 && seeds.some((seed) => closeTo(stripped, seed.replace(/^bil+/, "")))) return true;
  for (const token of folded.split(" ").filter((part) => part.length >= 5)) {
    const sound = phonate(token);
    if (seeds.some((seed) => seed.length >= 5 && closeTo(sound, seed))) return true;
  }
  return false;
}

function mangledBillYes(text) {
  if (isYes(text)) return true;
  if (isNo(text)) return false;
  const folded = fold(text);
  if (/\b(what|show|total|kitna|enna|how|kya)\b/.test(folded)) return false;
  const crushed = folded.replace(/\s+/g, "");
  return /^[a-z\u0B80-\u0BFF\u0900-\u097F]{7,}$/i.test(crushed)
    && /(bil|pil|ser|set|sey|jod|add|arth|dung|thung|kav|seth|sert)/i.test(crushed)
    && !/(nah|no|venda|illa|mat)/i.test(crushed);
}

function isNo(text) {
  if (isYes(text)) return false;
  if (hears(text, ["no", "nope", "nah", "venda", "vendam", "illa", "illai", "nahi", "nahin", "வேண்டாம்", "இல்ல", "नहीं"])) {
    return true;
  }
  const folded = fold(text);
  return /\b(venda|vendam|ilah|illa|nahi|nahin|nope|mat)\b/.test(folded)
    || /mat\s*jod/.test(folded);
}

const spokenName = {
  aavin: { ta: "ஆவின் பால்", hi: "आविन दूध" },
  "aavin-standard": { ta: "ஆவின் ஸ்டாண்டர்ட் பால்", hi: "आविन स्टैंडर्ड दूध" },
  "aavin-toned": { ta: "ஆவின் டோன்ட் பால்", hi: "आविन टोन्ड दूध" },
  "aavin-slim": { ta: "ஆவின் ஸ்லிம் பால்", hi: "आविन स्लिम दूध" },
  milk: { ta: "பால்", hi: "दूध" },
  papaya: { ta: "பப்பாளி", hi: "पपीता" },
  tomato: { ta: "தக்காளி", hi: "टमाटर" },
  "tomato-country": { ta: "நாட்டு தக்காளி", hi: "देशी टमाटर" },
  "tomato-bangalore": { ta: "பெங்களூர் தக்காளி", hi: "बैंगलोर टमाटर" },
  onion: { ta: "வெங்காயம்", hi: "प्याज" },
  banana: { ta: "வாழைப்பழம்", hi: "केला" },
  rice: { ta: "அரிசி", hi: "चावल" },
  bread: { ta: "பிரட்", hi: "ब्रेड" },
};

const spokenSection = {
  Vegetables: { ta: "காய்கறிகள்", hi: "सब्ज़ी" },
  Dairy: { ta: "பால் பொருட்கள்", hi: "डेयरी" },
  Staples: { ta: "மளிகை", hi: "राशन" },
  Bakery: { ta: "பேக்கரி", hi: "बेकरी" },
};

const spokenSide = {
  left: { ta: "இடது பக்கம்", hi: "बाईं तरफ" },
  right: { ta: "வலது பக்கம்", hi: "दाईं तरफ" },
};

const spokenPosition = {
  "near the front": { ta: "முன்பக்கம்", hi: "आगे" },
  "first bay": { ta: "முதல் அலமாரி", hi: "पहली शेल्फ" },
  "second bay": { ta: "இரண்டாவது அலமாரி", hi: "दूसरी शेल्फ" },
  "third bay": { ta: "மூன்றாவது அலமாரி", hi: "तीसरी शेल्फ" },
  "milk shelves": { ta: "பால் அலமாரி", hi: "दूध की शेल्फ" },
  "halfway along": { ta: "பாதி தூரத்தில்", hi: "बीच में" },
  "tomato bay": { ta: "தக்காளி அலமாரி", hi: "टमाटर की शेल्फ" },
  "first tomato crate": { ta: "முதல் பெட்டி", hi: "पहली टोकरी" },
  "second tomato crate": { ta: "இரண்டாவது பெட்டி", hi: "दूसरी टोकरी" },
  "near the entrance": { ta: "நுழைவுக்கு அருகில்", hi: "प्रवेश के पास" },
  "fruit bay near the back": { ta: "பின் பக்கம் பழ அலமாரி", hi: "पीछे फल की शेल्फ" },
  "middle of the aisle": { ta: "வரிசையின் நடுவில்", hi: "गलियारे के बीच में" },
  "end of the aisle": { ta: "வரிசையின் கடைசியில்", hi: "गलियारे के आखिर में" },
};

function local(map, key, lang) {
  return map[key]?.[lang] || map[key]?.en || key;
}

function placeLine(item, lang) {
  const en = `${item.name}. ${item.section}, aisle ${item.aisle}, ${item.side} side, ${item.position}.`;
  if (lang !== "ta" && lang !== "hi") return { say: en, en };
  const name = local(spokenName, item.id, lang);
  const section = local(spokenSection, item.section, lang);
  const side = local(spokenSide, item.side, lang);
  const position = local(spokenPosition, item.position, lang);
  const say = lang === "ta"
    ? `${name}. ${section} பகுதி, வரிசை ${item.aisle}, ${side}, ${position}.`
    : `${name}. ${section} सेक्शन, गलियारा ${item.aisle}, ${side}, ${position}.`;
  return { say, en };
}

function variantQuestion(parent, lang) {
  const kids = childrenOf(parent.id);
  const names = kids.map((kid) => kid.variant || kid.name).join(", ");
  const en = `${parent.name} has ${kids.length} variants: ${names}. Which one?`;
  const localNames = kids.map((kid) => local(spokenName, kid.id, lang)).join(", ");
  if (lang === "ta") {
    return `${local(spokenName, parent.id, "ta")}. ${kids.length} வகை இருக்கு: ${localNames}. எது?`;
  }
  if (lang === "hi") {
    return `${local(spokenName, parent.id, "hi")}. ${kids.length} तरह हैं: ${localNames}. कौनसा?`;
  }
  return en;
}

function againLine(lang) {
  if (lang === "hi") return "एक बार फिर बोलिए.";
  if (lang === "ta") return "இன்னொரு தடவை சொல்லுங்க.";
  return "Say the item again.";
}

function contentWords(text) {
  // Use clean() not fold() — fold() collapses "aam" → "am" and drops mango asks.
  const skip = new Set([
    ...fillers,
    "kahan", "kaha", "where", "find", "have", "need", "want", "show", "get",
    "hai", "he", "ho", "the", "for", "item", "items",
  ]);
  return clean(text)
    .split(" ")
    .filter((word) => word.length >= 3 && !skip.has(word) && !/^\d+(?:\.\d+)?$/.test(word));
}

function askedName(text) {
  const words = contentWords(text);
  if (!words.length) return "";
  const name = words.sort((a, b) => b.length - a.length)[0];
  // Hindi mango is commonly "aam"; same latin letters as Tamil yes — only as a product name here.
  if (name === "aam") return "mango";
  return name;
}

function unknownItem(lang, name) {
  const en = name
    ? `We don't have ${name} in this store.`
    : "That item is not in this store.";
  if (lang === "ta") {
    const say = name
      ? `${name} இந்த கடையில் இல்லை.`
      : "அந்த பொருள் இந்த கடையில் இல்லை.";
    return { say, en, location: null, added: null };
  }
  if (lang === "hi") {
    const say = name
      ? `${name} इस दुकान में नहीं है.`
      : "यह चीज़ इस दुकान में नहीं है.";
    return { say, en, location: null, added: null };
  }
  return { say: en, en, location: null, added: null };
}

function shopItems() {
  return catalog.filter((item) => !item.parentId && item.id !== "milk");
}

function sectionOf(text) {
  const folded = fold(text);
  if (/\b(vegetable|vegetables|kaykari|sabzi|sabji)\b/.test(folded)) return "Vegetables";
  if (/\b(dairy|milk|paal|doodh)\b/.test(folded)) return "Dairy";
  if (/\b(staple|staples|ration|arisi|chawal|rice)\b/.test(folded) && !/\b(where|kahan|find)\b/.test(folded)) {
    return "Staples";
  }
  if (/\b(bakery|bread)\b/.test(folded) && !/\b(where|kahan|find)\b/.test(folded)) return "Bakery";
  return "";
}

function matchesAny(text, patterns) {
  return patterns.some((pattern) => pattern.test(text));
}

function isBrowse(text) {
  return matchesAny(text, [
    /\bwhat else\b/,
    /\bwhat (else )?(do you )?have\b/,
    /\bwhat('s| is) in (the )?store\b/,
    /\bwhat (items|products|things)\b/,
    /\b(show|list|tell) (me )?(the )?(items|products|catalog|list|store)\b/,
    /\bavailable items\b/,
    /\bin (the )?store (what|items)\b/,
    /\bkya kya (hai|he)\b/,
    /\bkya available\b/,
    /\baukath\b/,
    /\benna (enna )?(iruku|irukku|irukarthu|irukku)\b/,
    /\bkadai(yil|la)? enna\b/,
    /\bstore la enna\b/,
    /\bmenu (enna|kya)\b/,
  ]);
}

function isHelp(text) {
  return matchesAny(text, [
    /\bhelp\b/,
    /\bwhat can you do\b/,
    /\bhow (do|does|to) (this|it) work\b/,
    /\bhow to use\b/,
    /\budiyavum\b/,
    /\bmadhiri sol\b/,
    /\bmadad\b/,
  ]);
}

function isGreet(text) {
  return matchesAny(text, [
    /^(hi|hello|hey|yo)\b/,
    /\bvanakkam\b/,
    /\bnamaste\b/,
    /\bnamaskar\b/,
  ]);
}

function isBillAsk(text) {
  if (isYes(text) || isNo(text) || /\b(add|serk|serth|jod|pay|upi|qr)\b/.test(text)) return false;
  return matchesAny(text, [
    /\b(my |the )?bill\b/,
    /\bbill total\b/,
    /\bmy total\b/,
    /\bhow much (is|for) (my |the )?bill\b/,
    /\bwhat('s| is) (on )?my bill\b/,
    /\bshow (me )?(my |the )?bill\b/,
    /\bbill enna\b/,
    /\bbill kitna\b/,
  ]);
}

function isPayAsk(text) {
  return matchesAny(text, [
    /\bhow (do i |to )?pay\b/,
    /\bpayment\b/,
    /\bupi\b/,
    /\bqr\b/,
    /\bscan (to )?pay\b/,
    /\bpay (now|kaise|epdi)\b/,
  ]);
}

function isPriceAsk(text) {
  return matchesAny(text, [
    /\b(how much|price|cost|rate|vila[ei]|kimat|keemat)\b/,
    /\b(kitna|kitni) (rup|rupe|hai|he)?\b/,
    /\bevlo\b/,
  ]);
}

function isStockAsk(text) {
  return matchesAny(text, [
    /\bdo you have\b/,
    /\bis there\b/,
    /\bin stock\b/,
    /\bavailable\b/,
    /\bstock\b/,
    /\biruka\b/,
    /\birukka\b/,
    /\bhai kya\b/,
    /\bmilega\b/,
  ]);
}

function isCancel(text) {
  return matchesAny(text, [
    /\bcancel\b/,
    /\bnever mind\b/,
    /\bforget it\b/,
    /\bstop\b/,
    /\bskip\b/,
    /\bleave it\b/,
    /\bvidu\b/,
    /\bvitra\b/,
    /\bchhodo\b/,
    /\bchodo\b/,
  ]);
}

function isFindAsk(text) {
  return matchesAny(text, [
    /\bwhere\b/,
    /\bkahan\b/,
    /\bkaha\b/,
    /\bfind\b/,
    /\blooking for\b/,
    /\bi need\b/,
    /\bi want\b/,
    /\bget me\b/,
    /\beng[ea]\b/,
  ]);
}

function catalogSummary(lang, section) {
  const items = shopItems().filter((item) => !section || item.section === section);
  const sections = [...new Set(items.map((item) => item.section))];
  const enParts = sections.map((sec) => {
    const group = items.filter((item) => item.section === sec);
    return `${sec}: ${group.map((item) => item.name).join(", ")}`;
  });
  const en = section
    ? `In ${section} we have ${items.map((item) => item.name).join(", ")}.`
    : `In this store we have ${enParts.join(". ")}.`;
  if (lang === "ta" || lang === "hi") {
    const parts = sections.map((sec) => {
      const group = items.filter((item) => item.section === sec);
      return `${local(spokenSection, sec, lang)}: ${group.map((item) => local(spokenName, item.id, lang)).join(", ")}`;
    });
    const say = section
      ? lang === "ta"
        ? `${local(spokenSection, section, "ta")} பகுதியில் ${items.map((item) => local(spokenName, item.id, "ta")).join(", ")} இருக்கு.`
        : `${local(spokenSection, section, "hi")} में ${items.map((item) => local(spokenName, item.id, "hi")).join(", ")} हैं.`
      : lang === "ta"
        ? `இந்த கடையில் ${parts.join(". ")}.`
        : `इस दुकान में ${parts.join(". ")}.`;
    return { say, en, location: null, added: null };
  }
  return { say: en, en, location: null, added: null };
}

function helpLine(lang) {
  const en = "Say an item to find its place, ask what is in the store, ask a price, check your bill, or say help.";
  if (lang === "ta") {
    return {
      say: "பொருள் சொன்னா இடம் சொல்லுவேன். கடையில் என்ன இருக்கு, விலை, பில் என்னனு கேட்கலாம்.",
      en,
      location: null,
      added: null,
    };
  }
  if (lang === "hi") {
    return {
      say: "चीज़ बोलो तो जगह बताऊँगा. दुकान में क्या है, भाव, या बिल भी पूछ सकते हो.",
      en,
      location: null,
      added: null,
    };
  }
  return { say: en, en, location: null, added: null };
}

function greetLine(lang) {
  const en = "Hi. Tell me an item, or ask what is in the store.";
  if (lang === "ta") {
    return { say: "வணக்கம். ஒரு பொருள் சொல்லுங்க, அல்லது கடையில் என்ன இருக்குனு கேளுங்க.", en, location: null, added: null };
  }
  if (lang === "hi") {
    return { say: "नमस्ते. कोई चीज़ बोलो, या पूछो दुकान में क्या है.", en, location: null, added: null };
  }
  return { say: en, en, location: null, added: null };
}

function payLine(lang, session) {
  const total = billTotal(session);
  const en = total
    ? `Your total is ${total} rupees. Scan the UPI code on the bill to pay.`
    : "Add items to the bill, then scan the UPI code to pay.";
  if (lang === "ta") {
    const say = total
      ? `மொத்தம் ${total} ரூபாய். பில்லில் இருக்கும் UPI குறியீட்டை ஸ்கேன் பண்ணுங்க.`
      : "முதலில் பில்லில் பொருள் சேருங்க. பிறகு UPI குறியீட்டை ஸ்கேன் பண்ணலாம்.";
    return { say, en, location: null, added: null };
  }
  if (lang === "hi") {
    const say = total
      ? `कुल ${total} रुपये. बिल पर UPI कोड स्कैन करके भुगतान करें.`
      : "पहले बिल में चीज़ जोड़ें. फिर UPI कोड से भुगतान करें.";
    return { say, en, location: null, added: null };
  }
  return { say: en, en, location: null, added: null };
}

function priceLine(item, lang) {
  if (!sellable(item)) {
    const kids = childrenOf(item.id).filter(sellable);
    const en = `${item.name} has options: ${kids.map((kid) => `${kid.variant || kid.name} at ${kid.price} rupees`).join(", ")}. Which one?`;
    if (lang === "ta") {
      return {
        say: `${local(spokenName, item.id, "ta")}. ${kids.map((kid) => `${local(spokenName, kid.id, "ta")} ${kid.price} ரூபாய்`).join(", ")}. எது?`,
        en,
        location: null,
        added: null,
      };
    }
    if (lang === "hi") {
      return {
        say: `${local(spokenName, item.id, "hi")}. ${kids.map((kid) => `${local(spokenName, kid.id, "hi")} ${kid.price} रुपये`).join(", ")}. कौनसा?`,
        en,
        location: null,
        added: null,
      };
    }
    return { say: en, en, location: null, added: null };
  }
  const unit = item.byWeight ? "kg" : item.unit;
  const en = `${item.name} is ${item.price} rupees per ${unit}.`;
  if (lang === "ta") {
    return { say: `${local(spokenName, item.id, "ta")} ${item.price} ரூபாய் ${unit}.`, en, location: item, added: null };
  }
  if (lang === "hi") {
    return { say: `${local(spokenName, item.id, "hi")} ${item.price} रुपये प्रति ${unit}.`, en, location: item, added: null };
  }
  return { say: en, en, location: item, added: null };
}

function stockLine(item, lang) {
  if (!inStock(item)) return outOfStock(item, lang);
  if (!sellable(item)) {
    return {
      say: variantQuestion(item, lang),
      en: variantQuestion(item, "en"),
      location: null,
      added: null,
    };
  }
  const place = placeLine(item, lang);
  const en = `Yes. ${place.en} ${item.stock} in stock.`;
  if (lang === "ta") {
    return { say: `இருக்கு. ${place.say} ${item.stock} ஸ்டாக்.`, en, location: item, added: null };
  }
  if (lang === "hi") {
    return { say: `हाँ. ${place.say} ${item.stock} स्टॉक.`, en, location: item, added: null };
  }
  return { say: en, en, location: item, added: null };
}

function cancelLine(lang) {
  const en = "Okay. Cancelled. Tell me the next item.";
  if (lang === "ta") return { say: "சரி. நிறுத்திட்டேன். அடுத்த பொருள் சொல்லுங்க.", en, location: null, added: null };
  if (lang === "hi") return { say: "ठीक है. रद्द कर दिया. अगली चीज़ बोलो.", en, location: null, added: null };
  return { say: en, en, location: null, added: null };
}

export function detectIntent(raw, text, hits, session) {
  // Intent phrases use the original utterance. hear() strips where/kahan and would hide find-asks.
  const spoken = clean(raw);
  const normalized = clean(text || raw);
  if (isCancel(spoken) || isCancel(normalized)) return { intent: "cancel", entities: {} };
  if ((isGreet(spoken) || isGreet(normalized)) && !hits.length) return { intent: "greet", entities: {} };
  if (isHelp(spoken) || isHelp(normalized)) return { intent: "help", entities: {} };
  if (isBrowse(spoken) || isBrowse(normalized)) {
    return { intent: "browse", entities: { section: sectionOf(spoken) || sectionOf(normalized) } };
  }
  if (isPayAsk(spoken) || isPayAsk(normalized)) return { intent: "pay", entities: {} };
  if (isBillAsk(spoken) || isBillAsk(normalized)) return { intent: "bill", entities: {} };
  if (hits.length && (isPriceAsk(spoken) || isPriceAsk(normalized))) {
    return { intent: "price", entities: { items: hits } };
  }
  if (hits.length && (isStockAsk(spoken) || isStockAsk(normalized))) {
    return { intent: "stock", entities: { items: hits } };
  }
  if (hits.length) return { intent: "find", entities: { items: hits } };
  if (isPriceAsk(spoken) || isStockAsk(spoken) || isFindAsk(spoken)
    || isPriceAsk(normalized) || isStockAsk(normalized) || isFindAsk(normalized)) {
    return { intent: "unknown_item", entities: { name: askedName(text) || askedName(raw) || "" } };
  }
  if (session?.pending && (isYes(text) || isNo(text) || spokenAmount(text) != null)) {
    return { intent: "pending_answer", entities: {} };
  }
  if (contentWords(text).length || contentWords(raw).length) {
    return { intent: "unknown_item", entities: { name: askedName(text) || askedName(raw) || "" } };
  }
  return { intent: "clarify", entities: {} };
}

function addedLine(lang) {
  if (lang === "hi") return "बिल में जोड़ दिया.";
  if (lang === "ta") return "பில்லில் சேர்த்தாச்சு.";
  return "Added to the bill.";
}

function quantityAsk(lang) {
  if (lang === "hi") return "कितना चाहिए?";
  if (lang === "ta") return "எவ்வளவு வேணும்?";
  return "How much do you need?";
}

function confirmAsk(item, amount, lang) {
  const unit = item.byWeight ? "kg" : item.unit;
  const name = local(spokenName, item.id, lang);
  if (lang === "ta") return `${name}, ${amount} ${unit}. பில்லில் சேர்க்கவா?`;
  if (lang === "hi") return `${name}, ${amount} ${unit}. बिल में जोड़ूँ?`;
  return `${item.name}, ${amount} ${unit}. Add it to the bill?`;
}

function declinedLine(lang) {
  if (lang === "hi") return "बिल में नहीं जोड़ा.";
  if (lang === "ta") return "பில்லில் சேர்க்கல.";
  return "Left off the bill.";
}

function billSpeech(lines, lang) {
  if (!lines.length) {
    if (lang === "hi") return "बिल खाली है.";
    if (lang === "ta") return "பில் காலி.";
    return "The bill is empty.";
  }
  const total = lines.reduce((sum, line) => sum + line.total, 0);
  if (lang === "ta") {
    const parts = lines.map((line) => `${local(spokenName, line.id, "ta")}, ${line.amount} ${line.unit}, ${line.total} ரூபாய்`);
    return `பில். ${parts.join(". ")}. மொத்தம் ${total} ரூபாய்.`;
  }
  if (lang === "hi") {
    const parts = lines.map((line) => `${local(spokenName, line.id, "hi")}, ${line.amount} ${line.unit}, ${line.total} रुपये`);
    return `बिल. ${parts.join(". ")}. कुल ${total} रुपये.`;
  }
  const parts = lines.map((line) => `${line.name}, ${line.amount} ${line.unit}, ${line.total} rupees`);
  return `Bill. ${parts.join(". ")}. Total ${total} rupees.`;
}

function lineFor(item, qty) {
  const amount = qty?.amount || 1;
  const unit = item.byWeight ? "kg" : item.unit;
  const total = item.price * amount;
  return {
    id: item.id,
    name: item.name,
    amount,
    unit,
    price: item.price,
    total,
    byWeight: item.byWeight,
  };
}

export function createSession() {
  return { language: "en", openParentId: null, queue: [], bill: [], pending: null };
}

function quantityQuestion(item, lang) {
  const place = placeLine(item, lang);
  return {
    say: `${place.say} ${quantityAsk(lang)}`,
    en: `${place.en} How much do you need?`,
    location: item,
    added: null,
  };
}

function confirmQuestion(item, amount, lang) {
  return {
    say: confirmAsk(item, amount, lang),
    en: `${item.name}, ${amount} ${item.byWeight ? "kg" : item.unit}. Add it to the bill?`,
    location: item,
    added: null,
  };
}

function holdForQuantity(item) {
  return { item, stage: "qty", amount: null };
}

function inStock(item) {
  const options = childrenOf(item.id).filter(sellable);
  if (!sellable(item) && options.length) return options.some((kid) => kid.stock > 0);
  return item.stock > 0;
}

function outOfStock(item, lang) {
  const name = local(spokenName, item.id, lang);
  const say = lang === "ta"
    ? `${name} இப்போ கடையில் இல்லை. ஸ்டாக் முடிஞ்சிருச்சு.`
    : lang === "hi"
      ? `${name} अभी दुकान में नहीं है. स्टॉक खत्म हो गया है.`
      : `${item.name} is out of stock.`;
  return {
    say,
    en: `${item.name} is out of stock.`,
    location: item,
    added: null,
  };
}

function mapHits(hits) {
  return hits
    .map((item) => (item.id === "milk" ? catalog.find((row) => row.id === "aavin") : item))
    .filter((item) => item && !fillers.includes(item.name.toLowerCase()));
}

export function resolveUtterance(raw, session) {
  const text = hear(raw);
  const detected = languageOf(raw);
  const looking = isFindAsk(clean(raw)) || isPriceAsk(clean(raw)) || isStockAsk(clean(raw));
  // Never treat "aam kahan hai" / "where is X" as a bill yes.
  const shortAnswer = !looking && (
    /^(yes|yeah|yep|ok|okay|no|nope|haan|han|aam|ama|seri|sari|venda|vendam|illa|nahi|nahin|\d+(?:\.\d+)?(?:\s*(?:kg|kilo|litre|liter|l|pack))?)$/i.test(clean(raw))
    || spokenAmount(text) != null
    || isYes(text)
    || isNo(text)
  );
  // Once the shopper has used Tamil or Hindi, keep bilingual replies even if later answers are English-only.
  if (detected === "ta" || detected === "hi") {
    session.language = detected;
  } else if (session.language !== "ta" && session.language !== "hi") {
    session.language = "en";
  }
  const lang = session.language;
  if (!text && !clean(raw)) {
    return { say: againLine(lang), en: "Say the item again.", location: null, added: null };
  }

  const hits = mapHits(findHits(text || raw));
  const intent = detectIntent(raw, text || raw, hits, session);

  if (session.pending?.stage === "qty" || session.pending?.stage === "bill") {
    if (["browse", "help", "greet", "bill", "pay", "cancel", "find", "unknown_item"].includes(intent.intent)) {
      session.pending = null;
    } else if (intent.intent === "pending_answer" || shortAnswer || (!looking && (isYes(text) || isNo(text))) || spokenAmount(text) != null) {
      return answerPending(session, text, lang);
    } else {
      return answerPending(session, text, lang);
    }
  }

  if (intent.intent === "cancel") {
    session.pending = null;
    session.openParentId = null;
    session.queue = [];
    return cancelLine(lang);
  }
  if (intent.intent === "greet") return greetLine(lang);
  if (intent.intent === "help") return helpLine(lang);
  if (intent.intent === "browse") return catalogSummary(lang, intent.entities.section || "");
  if (intent.intent === "pay") return payLine(lang, session);
  if (intent.intent === "bill") {
    return {
      say: billSpeech(session.bill, lang),
      en: billSpeech(session.bill, "en"),
      location: null,
      added: null,
    };
  }
  if (intent.intent === "price") return priceLine(intent.entities.items[0], lang);
  if (intent.intent === "stock") return stockLine(intent.entities.items[0], lang);
  if (intent.intent === "unknown_item") return unknownItem(lang, intent.entities.name || askedName(text));
  if (intent.intent === "clarify") {
    return { say: againLine(lang), en: "Say the item again.", location: null, added: null };
  }

  if (session.openParentId) {
    const parent = catalog.find((item) => item.id === session.openParentId);
    const chosen = hits.find((item) => item.parentId === parent.id) || hits.find((item) => item.id === parent.id && sellable(item));
    if (chosen && sellable(chosen)) {
      session.openParentId = null;
      if (!inStock(chosen)) return outOfStock(chosen, lang);
      session.pending = holdForQuantity(chosen);
      return quantityQuestion(chosen, lang);
    }
    if (!inStock(parent)) {
      session.openParentId = null;
      return outOfStock(parent, lang);
    }
    return {
      say: variantQuestion(parent, lang),
      en: variantQuestion(parent, "en"),
      location: null,
      added: null,
    };
  }

  if (!hits.length) {
    return { say: againLine(lang), en: "Say the item again.", location: null, added: null };
  }

  for (const item of hits) {
    if (!session.queue.some((row) => row.id === item.id)) session.queue.push(item);
  }
  return drain(session, lang, null);
}

function answerPending(session, text, lang) {
  const pending = session.pending;
  const item = pending.item;
  if (isNo(text) && !mangledBillYes(text)) {
    session.pending = null;
    const skipped = {
      say: declinedLine(lang),
      en: "Left off the bill.",
      location: item,
      added: null,
    };
    if (!session.queue.length) return skipped;
    const next = drain(session, lang, null);
    return { ...next, say: `${skipped.say} ${next.say}`, en: `${skipped.en} ${next.en}` };
  }
  if (pending.stage === "qty") {
    const amount = spokenAmount(text);
    if (!amount) {
      return {
        say: quantityAsk(lang),
        en: "How much do you need?",
        location: item,
        added: null,
      };
    }
    pending.stage = "bill";
    pending.amount = amount;
    return confirmQuestion(item, amount, lang);
  }
  if (!mangledBillYes(text)) {
    return confirmQuestion(item, pending.amount, lang);
  }
  const added = lineFor(item, { amount: pending.amount });
  session.bill.push(added);
  session.pending = null;
  if (session.queue.length) {
    const next = drain(session, lang, { item, added });
    return next;
  }
  const several = session.bill.length > 1;
  return {
    say: several ? billSpeech(session.bill, lang) : addedLine(lang),
    en: several ? billSpeech(session.bill, "en") : "Added to the bill.",
    location: item,
    added,
  };
}

function drain(session, lang, last = null) {
  while (session.queue.length) {
    const item = session.queue[0];
    const options = childrenOf(item.id);
    if (!sellable(item) && options.length) {
      session.queue.shift();
      if (!inStock(item)) return outOfStock(item, lang);
      session.openParentId = item.id;
      const question = variantQuestion(item, lang);
      const english = variantQuestion(item, "en");
      const heard = last ? `${addedLine(lang)} ${question}` : question;
      const heardEn = last ? `${addedLine("en")} ${english}` : english;
      return {
        say: heard,
        en: heardEn,
        location: last?.item || null,
        added: last?.added || null,
      };
    }
    session.queue.shift();
    if (!sellable(item)) continue;
    if (!inStock(item)) {
      const empty = outOfStock(item, lang);
      if (!session.queue.length) return empty;
      const next = drain(session, lang, last);
      return {
        ...next,
        say: `${empty.say} ${next.say}`,
        en: `${empty.en} ${next.en}`,
        location: item,
        added: next.added,
      };
    }
    session.pending = holdForQuantity(item);
    const ask = quantityQuestion(item, lang);
    if (!last) return ask;
    return {
      ...ask,
      say: `${addedLine(lang)} ${ask.say}`,
      en: `${addedLine("en")} ${ask.en}`,
      added: last.added,
    };
  }

  if (!last) {
    return { say: againLine(lang), en: "Say the item again.", location: null, added: null };
  }
  const several = session.bill.length > 1;
  return {
    say: several ? billSpeech(session.bill, lang) : addedLine(lang),
    en: several ? billSpeech(session.bill, "en") : "Added to the bill.",
    location: last.item,
    added: last.added,
  };
}

export function billTotal(session) {
  return session.bill.reduce((sum, line) => sum + line.total, 0);
}

export const UPI_VPA = "voiceshopper@upi";

export function upiLink(amount) {
  if (!amount) return "";
  return `upi://pay?pa=${UPI_VPA}&pn=${encodeURIComponent("Voice shopper")}&am=${amount}&cu=INR`;
}
