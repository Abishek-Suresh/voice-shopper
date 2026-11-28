import { catalog, childrenOf, sellable } from "./catalog.js";

const fillers = [
  "naan", "romba", "nerama", "thedikittu", "iruken", "aana", "kandu",
  "pidika", "mudiyala", "please", "kahan", "hai", "chahiye", "ek",
  "i", "have", "been", "looking", "for", "cannot", "find", "it",
  "the", "and", "a", "an",
];

function clean(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[“”"'.?,!]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function languageOf(text) {
  if (/[\u0B80-\u0BFF]/.test(text) || /\b(paal|pal|pappaali|papaali|pappali|papali|thakkali|vengayam|arisi|naan|nerama|romba|roman|thedikittu|kedaiika|maatingithu)\b/.test(text)) {
    return "ta";
  }
  if (/[\u0900-\u097F]/.test(text) || /\b(doodh|dudh|dhood|papita|papeeta|tamatar|tamater|pyaaz|pyaz|piyaz|chawal|chaval|kahan|chahiye)\b/.test(text)) {
    return "hi";
  }
  return "en";
}

export function hear(text) {
  let value = clean(text);
  value = value
    .replace(/\b(doodh|dudh|dhood|dood)\b/g, "doodh")
    .replace(/\b(papeeta|papitaa)\b/g, "papita")
    .replace(/\b(tamater|tamaatar)\b/g, "tamatar")
    .replace(/\b(pyaz|piyaz|piaaz|piyaaz)\b/g, "pyaaz")
    .replace(/\bchaval\b/g, "chawal");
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

function findHits(text) {
  const tokens = fold(text).split(" ").filter(Boolean);
  const hits = [];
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
      hits.push(best.item);
      i += best.parts - 1;
    }
  }
  return hits;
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

function isYes(text) {
  return hears(text, [
    "yes", "yeah", "yep", "ok", "okay", "add",
    "haan", "han", "ji", "jod", "jodo", "kripya",
    "aam", "ama", "sari", "seri",
    "serkavum", "serkavam", "serkava", "serka",
    "serthudunga", "serthudu", "serthunga", "serthutinga", "sethudunga", "sethudu",
    "billil serkavum", "billil serthudunga",
    "ஆமா", "ஆம்", "சரி", "சேர்க்கவும்", "சேர்த்துடுங்க", "சேர்த்துடு",
    "हाँ", "हां", "जी", "जोड़",
  ]);
}

function isNo(text) {
  return hears(text, ["no", "nope", "nah", "venda", "vendam", "illa", "illai", "nahi", "nahin", "வேண்டாம்", "இல்ல", "नहीं"]);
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
  return { language: "ta", openParentId: null, queue: [], bill: [], pending: null };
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

export function resolveUtterance(raw, session) {
  const text = hear(raw);
  const lang = languageOf(text) === "en" ? session.language : languageOf(text);
  session.language = lang;
  if (!text) {
    return { say: againLine(lang), en: "Say the item again.", location: null, added: null };
  }

  const hits = findHits(text);

  if (session.pending?.stage === "qty" || session.pending?.stage === "bill") {
    return answerPending(session, text, lang);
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

  const meaningful = hits
    .map((item) => (item.id === "milk" ? catalog.find((row) => row.id === "aavin") : item))
    .filter((item) => item && !fillers.includes(item.name.toLowerCase()));
  if (!meaningful.length) {
    return { say: againLine(lang), en: "Say the item again.", location: null, added: null };
  }

  for (const item of meaningful) {
    if (!session.queue.some((row) => row.id === item.id)) session.queue.push(item);
  }
  return drain(session, lang, null);
}

function answerPending(session, text, lang) {
  const pending = session.pending;
  const item = pending.item;
  if (isNo(text) && !isYes(text)) {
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
  if (!isYes(text)) {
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
