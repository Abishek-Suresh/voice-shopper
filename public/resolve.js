import { catalog, childrenOf, sellable } from "./catalog.js";
import { floorSections, floorSpoken } from "./catalog-floor.js";
import { entranceSide, floorZones, herePoint, matchZone, zoneRowPin } from "./floor.js";
import { groceryName } from "./groceries.js";
import { learnedBlocks } from "./learned.js";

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

export function languageOf(text) {
  const value = clean(text);
  if (/[\u0C00-\u0C7F]/.test(value)) return "te";
  if (/[\u0C80-\u0CFF]/.test(value)) return "kn";
  if (/[\u0D00-\u0D7F]/.test(value)) return "ml";
  if (/[\u0B80-\u0BFF]/.test(value)) return "ta";
  if (/[\u0900-\u097F]/.test(value)) return "hi";
  // "aam kahan hai" is Hindi mango, not Tamil yes (aam/ஆம்).
  if (/\b(kahan|kaha)\b/.test(value) && /\b(aam|pyaaz|pyaz|piyaz|doodh|dudh|papita|tamatar|tamater|kela|kele|chawal|chaval)\b/.test(value)) {
    return "hi";
  }
  if (/\b(savala|ulli|evide|entha|enthu|undu|undo|malayalam|cherkku|cherkanam|aano|kappalanga|pappaya|vazhappazham|vazha)\b/.test(value)) {
    return "ml";
  }
  if (/\b(ullipaya|ullipaaya|erragadda|paalu|biyyam|boppayi|boppai|aratipandu|ekkada|avunu|telugu)\b/.test(value)) {
    return "te";
  }
  if (/\b(eerulli|irulli|neerulli|haalu|akki|balehannu|hannu|mavina|elli|ide|houdu|haudu|angadi|kannada)\b/.test(value)) {
    return "kn";
  }
  // Romanized Tamil cues — include enna/irukku/shop la (ASR never writes Tamil script).
  // "enakku pepsi vangnum" is still Tamil when ASR drops a letter from vaanganum.
  if (/\b(enakku|enaku|ennakku|ennaku|yenakku|enakum|unakku|vangnum|vaangum|vaangunga|vangunga|kudunga|kodunga)\b/.test(value)) {
    return "ta";
  }
  if (/\b(paal|pal|pall|paul|pool|pearl|parle|pol|pappaali|papaali|pappali|papali|thakkali|thakali|vengayam|arisi|vazhai|vaazhai|vazhaipazham|vaazhaipazham|naan|nerama|romba|roman|thedikittu|kedaiika|maatingithu|serkavum|serthudunga|serthunga|serthu|vidunga|venda|vendam|illa|illai|aam|ama|rendu|onnu|moonu|arai|billil|pannunga|podunga|enn|enna|ethu|evlo|iruku|irukku|irukka|irukarthu|venum|venu|vaanganum|vanganum|wanganum|wantanum|vaanga|vanga|kadai|kadaiyil|kadaila)\b/.test(value)
    || /\b(shop|store|kadai)\s*la\b/.test(value)
    || /\benna\s+enna\b/.test(value)) {
    return "ta";
  }
  if (/\b(doodh|dudh|dhood|papita|papeeta|tamatar|tamater|pyaaz|pyaz|piyaz|chawal|chaval|kela|kele|kahan|kaha|chahiye|haan|han|nahi|nahin|mujhe|kripya|jod|jodo|kitna|kitni|dukaan|dukan|dookan|dokaan|kya|kaun|kon|kaunse|kaunsi|konsa|konsi|saman|samaaan|saamaan|cheezein|cheezien|cheez|cheeze|vastu|maujood|mojood|uplabdh|hain)\b/.test(value)) {
    return "hi";
  }
  return "en";
}

function isRegional(lang) {
  return lang === "ta" || lang === "hi" || lang === "ml" || lang === "te" || lang === "kn";
}

function isBriefReply(text) {
  const value = clean(text);
  if (!value) return true;
  const words = value.split(/\s+/).filter(Boolean);
  if (words.length <= 4 && spokenAmount(value) != null) return true;
  // Short yes/qty leftovers stay in the shopper's regional language.
  if (/^(yes|yeah|yep|ok|okay|no|nope|haan|han|aam|ama|seri|sari|aano|athe|venda|vendam|illa|nahi|nahin|avunu|houdu|haudu|vaddu|beda)\b/i.test(value)
    && words.length <= 8) {
    return true;
  }
  return /^(one|two|three|four|five|half|quarter|\d+(?:\.\d+)?)(\s*(kg|kilo|litre|liter|l|pack|packs|gram|grams|g))?$/i.test(value);
}

/** Clear English ask after a Tamil/Hindi/Malayalam trip → switch replies to English. */
export function shouldAdoptEnglish(raw) {
  const value = clean(raw);
  if (!value || languageOf(value) !== "en") return false;
  if (preferredLangFrom(value) === "en") return true;
  if (isBriefReply(value)) return false;
  if (/\b(where (is|are)|how much|do you have|i need|i want|show me|get me|looking for|what is|what else|what are|available|my bill|clear bill|remove|pay|onion|tomato|tomatoes|banana|bananas|milk|rice|bread|papaya)\b/.test(value)
    && !/^(yes|yeah|yep|ok|okay|no|nope)\b/.test(value)) {
    return true;
  }
  const englishWords = value.split(/\s+/).filter((word) => /^[a-z]+$/i.test(word) && word.length > 1);
  return englishWords.length >= 3;
}

export function hear(text) {
  let value = clean(text);
  value = value
    .replace(/\bi (do )?not find\b/g, " ")
    .replace(/\bi (can'?t|cannot) find\b/g, " ")
    .replace(/\b(where is|where are|looking for|i need|i want|show me|get me)\b/g, " ")
    .replace(/\b(kahan|kaha)\s+(hai|he|ho)\b/g, " ")
    .replace(/\b(evide|evideya)\b/g, " ")
    .replace(/\b(chahiye|mila|mil|nahi mil|undu|undo)\b/g, " ")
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
    // en-IN ASR turns Tamil "paal" into Paul / pool / pearl / pall.
    .replace(/\b(paul|pool|pearl|pall|pol|fall|pull)\b/g, "paal")
    .replace(/\bparle\b(?!\s*g\b)(?!\s*-g\b)(?!\s+biscuit\b)/g, "paal")
    .replace(/\b(paal|pal|milk|doodh)\s*packets?\b/g, "paal")
    .replace(/\bpackets?\s*(of\s*)?(paal|pal|milk|doodh)\b/g, "paal")
    // Tamil "vaanganum / venum" shopping verbs — keep as cues, not product names.
    .replace(/\b(vaanganum|vanganum|wanganum|wantanum|vaanga|vanga|venum|venu)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (/\b(kahan|kaha|hai|chahiye)\b/.test(value)) value = value.replace(/\bdude\b/g, "doodh");
  // Bare "packet" after milk repair still means milk in this store.
  if (/^packets?$/.test(value)) value = "paal";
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

function vowelFold(text) {
  return clean(text)
    .replace(/\bromaan\b/g, "romba")
    .replace(/\broman\b/g, "romba")
    .replace(/aa/g, "a")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/ii/g, "i")
    .replace(/uu/g, "u");
}

// A category word on one brand ("tea" → Taj Mahal, "energy drink" → Red Bull)
// must not drag a different product to that bay.
const categoryAliases = new Set(["tea", "chai", "energy drink"]);

function findHits(text) {
  const aliasIndex = sortedAliases();
  const rawTokens = clean(text).split(" ").filter(Boolean);
  const tokens = rawTokens.map((token) => fold(token));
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
      if (slice !== row.alias) continue;
      // fold("aam") and the English word "am" are the same. Only the mango word counts.
      if (row.alias === "am" && rawTokens[i] !== "aam") continue;
      if (!best || parts.length > best.parts) best = { item: row.item, parts: parts.length, alias: row.alias };
    }
    if (best) {
      const extra = tokens.some((token, index) => {
        if (index >= i && index < i + best.parts) return false;
        return token.length >= 4 && !fillers.includes(token) && !fillers.includes(rawTokens[index]);
      });
      if (categoryAliases.has(best.alias) && extra) {
        // "green tea" / "monster energy drink" name something this bay does not stock.
      } else {
        push(best.item);
        i += best.parts - 1;
      }
    }
  }
  if (hits.length) return hits;
  // Whole-token containment only — never "bread" inside "breadfruit".
  const folded = tokens.join(" ");
  const padded = ` ${folded} `;
  for (const row of aliasIndex) {
    if (row.alias.length < 4) continue;
    if (!padded.includes(` ${row.alias} `)) continue;
    if (categoryAliases.has(row.alias)) {
      const rest = folded.replace(row.alias, " ").split(" ").filter((token) => token.length >= 4 && !fillers.includes(token));
      if (rest.length) continue;
    }
    push(row.item);
  }
  if (hits.length) return hits;
  // Compare before doubled letters collapse, so "maggi" is not "malli".
  for (const token of rawTokens) {
    const spoken = vowelFold(token);
    if (spoken.length < 4 || fillers.includes(spoken) || fillers.includes(token)) continue;
    let best = null;
    const sound = softSound(spoken);
    for (const item of catalog) {
      for (const rawAlias of item.aliases) {
        const alias = vowelFold(rawAlias);
        if (alias.includes(" ") || alias.length < 4) continue;
        if (alias[0] !== spoken[0]) continue;
        if (Math.abs(alias.length - spoken.length) > 1) continue;
        const distance = editDistance(spoken, alias);
        const soundDistance = editDistance(sound, softSound(alias));
        // Substitution-only typos (same length, 1 edit) or exact softSound match.
        // Blocks bandana→banana and panama→papaya while keeping papali-style folds.
        const sameLengthTypo = spoken.length === alias.length && distance === 1;
        const softExact = soundDistance === 0 && Math.abs(spoken.length - alias.length) <= 1;
        const score = Math.min(distance, soundDistance);
        if ((sameLengthTypo || softExact) && score <= 1 && (!best || score < best.distance)) {
          best = { item, distance: score };
        }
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
  one: 1, oru: 1, onnu: 1, ek: 1, "ஒன்று": 1, "ஒன்னு": 1, "ഒന്ന്": 1,
  two: 2, rendu: 2, randu: 2, do: 2, "இரண்டு": 2, "രണ്ട്": 2,
  three: 3, moonu: 3, moonnu: 3, teen: 3, "மூன்று": 3, "മൂന്ന്": 3,
  four: 4, naalu: 4, char: 4,
  five: 5, anju: 5, paanch: 5, panch: 5,
  half: 0.5, arai: 0.5, aadha: 0.5, "அரை": 0.5,
};

function spokenAmount(text) {
  const value = clean(text);
  // 500 grams / 250 g → kg; never treat gram counts as whole kilos.
  const grams = value.match(/\b(\d+(?:\.\d+)?)\s*(g|gm|grams?)\b/);
  if (grams) return Number(grams[1]) / 1000;
  const ml = value.match(/\b(\d+(?:\.\d+)?)\s*(ml|millilitres?|milliliters?)\b/);
  if (ml) return Number(ml[1]) / 1000;
  const digits = value.match(/\b(\d+(?:\.\d+)?)\s*(kg|kilos?|litres?|liters?|l|pack)?\b/);
  if (digits) return Number(digits[1]);
  const folded = fold(text);
  for (const [word, amount] of Object.entries(amountWords)) {
    const token = /[\u0B80-\u0BFF]/.test(word) ? word : fold(word);
    if (new RegExp(`(?:^|\\s)${token}(?:\\s|$)`).test(/[\u0B80-\u0BFF]/.test(word) ? value : folded)) {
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
    "aano", "athe", "sherikkum", "cherkku", "cherkanam",
    "ஆமா", "ஆம்", "சரி", "சேர்க்கவும்", "சேர்த்துடுங்க", "சேர்த்துடு",
    "हाँ", "हां", "जी", "जोड़",
    "ആണോ", "അതെ", "ശരി", "ചേർക്കൂ",
    "avunu", "houdu", "haudu", "అవును", "ಹೌದು",
  ])) return true;
  const folded = fold(text);
  if (/\b(serth|serk|seth|jod|add|haan|han|aam|ama|seri|sari|kripya|please|aano|athe|cherk)\b/.test(folded)
    || /bill.*(ser|add|jod|pann|pod|cherk)/.test(folded)
    || /(ser|add|jod|cherk).*(bill|pil)/.test(folded)) {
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
  if (hears(text, ["no", "nope", "nah", "venda", "vendam", "illa", "illai", "nahi", "nahin", "vaddu", "beda", "வேண்டாம்", "இல்ல", "नहीं", "వద్దు", "ಬೇಡ"])) {
    return true;
  }
  const folded = fold(text);
  return /\b(venda|vendam|ilah|illa|nahi|nahin|nope|mat)\b/.test(folded)
    || /mat\s*jod/.test(folded);
}

const spokenName = {
  aavin: { ta: "ஆவின் பால்", hi: "आविन दूध", ml: "ആവിൻ പാൽ", te: "ఆవిన్ పాలు", kn: "ಆವಿನ್ ಹಾಲು" },
  "aavin-standard": { ta: "ஆவின் ஸ்டாண்டர்ட் பால்", hi: "आविन स्टैंडर्ड दूध", ml: "ആവിൻ സ്റ്റാൻഡേർഡ് പാൽ", te: "ఆవిన్ స్టాండర్డ్ పాలు", kn: "ಆವಿನ್ ಸ್ಟ್ಯಾಂಡರ್ಡ್ ಹಾಲು" },
  "aavin-toned": { ta: "ஆவின் டோன்ட் பால்", hi: "आविन टोन्ड दूध", ml: "ആവിൻ ടോൺഡ് പാൽ", te: "ఆవిన్ టోన్డ్ పాలు", kn: "ಆವಿನ್ ಟೋನ್ಡ್ ಹಾಲು" },
  "aavin-slim": { ta: "ஆவின் ஸ்லிம் பால்", hi: "आविन स्लिम दूध", ml: "ആവിൻ സ്ലിം പാൽ", te: "ఆవిన్ స్లిమ్ పాలు", kn: "ಆವಿನ್ ಸ್ಲಿಮ್ ಹಾಲು" },
  milk: { ta: "பால்", hi: "दूध", ml: "പാൽ", te: "పాలు", kn: "ಹಾಲು" },
  papaya: { ta: "பப்பாளி", hi: "पपीता", ml: "പപ്പായ", te: "బొప్పాయి", kn: "ಪಪ್ಪಾಯಿ" },
  tomato: { ta: "தக்காளி", hi: "टमाटर", ml: "തക്കാളി", te: "టమాటా", kn: "ಟೊಮ್ಯಾಟೊ" },
  "tomato-country": { ta: "நாட்டு தக்காளி", hi: "देशी टमाटर", ml: "നാടൻ തക്കാളി", te: "నాటు టమాటా", kn: "ನಾಟಿ ಟೊಮ್ಯಾಟೊ" },
  "tomato-bangalore": { ta: "பெங்களூர் தக்காளி", hi: "बैंगलोर टमाटर", ml: "ബെംഗളൂരു തക്കാളി", te: "బెంగళూరు టమాటా", kn: "ಬೆಂಗಳೂರು ಟೊಮ್ಯಾಟೊ" },
  onion: { ta: "வெங்காயம்", hi: "प्याज", ml: "സവാള", te: "ఉల్లిపాయ", kn: "ಈರುಳ್ಳಿ" },
  banana: { ta: "வாழைப்பழம்", hi: "केला", ml: "വാഴപ്പഴം", te: "అరటిపండు", kn: "ಬಾಳೆಹಣ್ಣು" },
  rice: { ta: "அரிசி", hi: "चावल", ml: "അരി", te: "బియ్యం", kn: "ಅಕ್ಕಿ" },
  bread: { ta: "பிரட்", hi: "ब्रेड", ml: "ബ്രെഡ്", te: "బ్రెడ్", kn: "ಬ್ರೆಡ್" },
  "britannia-bread": { ta: "பிரிடானியா பிரட்", hi: "ब्रिटानिया ब्रेड", ml: "ബ്രിട്ടാനിയ ബ്രെഡ്", te: "బ్రిటానియా బ్రెడ్", kn: "ಬ್ರಿಟಾನಿಯಾ ಬ್ರೆಡ್" },
  "modern-bread": { ta: "மாடர்ன் பிரட்", hi: "मॉडर्न ब्रेड", ml: "മോഡേൺ ബ്രെഡ്", te: "మాడర్న్ బ్రెడ్", kn: "ಮಾಡರ್ನ್ ಬ್ರೆಡ್" },
  ...floorSpoken,
};

const spokenSection = {
  Vegetables: { ta: "காய்கறிகள்", hi: "सब्ज़ी", ml: "പച്ചക്കറികൾ", te: "కూరగాయలు", kn: "ತರಕಾರಿಗಳು" },
  "Fresh produce": { ta: "காய்கறிகள்", hi: "ताज़ी सब्ज़ी", ml: "പച്ചക്കറികൾ", te: "తాజా కూరగాయలు", kn: "ತಾಜಾ ತರಕಾರಿ" },
  Dairy: { ta: "பால் பொருட்கள்", hi: "डेयरी", ml: "പാൽ ഉൽപ്പന്നങ്ങൾ", te: "పాల ఉత్పత్తులు", kn: "ಹಾಲಿನ ಉತ್ಪನ್ನಗಳು" },
  Staples: { ta: "மளிகை", hi: "राशन", ml: "അരി ധാന്യങ്ങൾ", te: "సరుకులు", kn: "ದಿನಸಿ" },
  Bakery: { ta: "பேக்கரி", hi: "बेकरी", ml: "ബേക്കറി", te: "బేకరీ", kn: "ಬೇಕರಿ" },
  "Packaged foods": { ta: "பேக்கரி", hi: "पैक्ड फूड", ml: "പായ്ക്ക് ഭക്ഷണം", te: "ప్యాక్ ఫుడ్", kn: "ಪ್ಯಾಕ್ ಆಹಾರ" },
  ...floorSections,
};

const spokenSide = {
  left: { ta: "இடது பக்கம்", hi: "बाईं तरफ", ml: "ഇടത് ഭാഗം", te: "ఎడమ వైపు", kn: "ಎಡಬದಿ" },
  right: { ta: "வலது பக்கம்", hi: "दाईं तरफ", ml: "വലത് ഭാഗം", te: "కుడి వైపు", kn: "ಬಲಬದಿ" },
};

const spokenPosition = {
  "near the front": { ta: "முன்பக்கம்", hi: "आगे", ml: "മുൻഭാഗത്ത്", te: "ముందు భాగం", kn: "ಮುಂಭಾಗ" },
  "first bay": { ta: "முதல் அலமாரி", hi: "पहली शेल्फ", ml: "ആദ്യ ഷെൽഫ്", te: "మొదటి షెల్ఫ్", kn: "ಮೊದಲ ಶೆಲ್ಫ್" },
  "second bay": { ta: "இரண்டாவது அலமாரி", hi: "दूसरी शेल्फ", ml: "രണ്ടാം ഷെൽഫ്", te: "రెండవ షెల్ఫ్", kn: "ಎರಡನೇ ಶೆಲ್ಫ್" },
  "third bay": { ta: "மூன்றாவது அலமாரி", hi: "तीसरी शेल्फ", ml: "മൂന്നാം ഷെൽഫ്", te: "మూడవ షెల్ఫ్", kn: "ಮೂರನೇ ಶೆಲ್ಫ್" },
  "milk shelves": { ta: "பால் அலமாரி", hi: "दूध की शेल्फ", ml: "പാൽ ഷെൽഫ്", te: "పాల షెల్ఫ్", kn: "ಹಾಲಿನ ಶೆಲ್ಫ್" },
  "halfway along": { ta: "பாதி தூரத்தில்", hi: "बीच में", ml: "നടുവിൽ", te: "మధ్యలో", kn: "ನಡುವೆ" },
  "tomato bay": { ta: "தக்காளி அலமாரி", hi: "टमाटर की शेल्फ", ml: "തക്കാളി ഷെൽഫ്", te: "టమాటా షెల్ఫ్", kn: "ಟೊಮ್ಯಾಟೊ ಶೆಲ್ಫ್" },
  "first tomato crate": { ta: "முதல் பெட்டி", hi: "पहली टोकरी", ml: "ആദ്യ ക്രേറ്റ്", te: "మొదటి పెట్టె", kn: "ಮೊದಲ ಪೆಟ್ಟಿಗೆ" },
  "second tomato crate": { ta: "இரண்டாவது பெட்டி", hi: "दूसरी टोकरी", ml: "രണ്ടാം ക്രേറ്റ്", te: "రెండవ పెట్టె", kn: "ಎರಡನೇ ಪೆಟ್ಟಿಗೆ" },
  "near the entrance": { ta: "நுழைவுக்கு அருகில்", hi: "प्रवेश के पास", ml: "പ്രവേശനത്തിനടുത്ത്", te: "ప్రవేశం దగ్గర", kn: "ಪ್ರವೇಶದ ಹತ್ತಿರ" },
  "fruit bay near the back": { ta: "பின் பக்கம் பழ அலமாரி", hi: "पीछे फल की शेल्फ", ml: "പിന്നിൽ പഴം ഷെൽഫ്", te: "వెనుక పండ్ల షెల్ఫ్", kn: "ಹಿಂದೆ ಹಣ್ಣಿನ ಶೆಲ್ಫ್" },
  "middle of the aisle": { ta: "வரிசையின் நடுவில்", hi: "गलियारे के बीच में", ml: "വരിയുടെ നടുവിൽ", te: "వరుస మధ్యలో", kn: "ಸಾಲಿನ ನಡುವೆ" },
  "end of the aisle": { ta: "வரிசையின் கடைசியில்", hi: "गलियारे के आखिर में", ml: "വരിയുടെ അറ്റത്ത്", te: "వరుస చివర", kn: "ಸಾಲಿನ ಕೊನೆ" },
};

function local(map, key, lang) {
  return map[key]?.[lang] || map[key]?.en || key;
}

function parentName(item) {
  if (!item.parentId) return "";
  const parent = catalog.find((row) => row.id === item.parentId);
  return parent?.name || "";
}

function placeLine(item, lang) {
  const bay = item.bay ? `bay ${item.bay}` : item.position;
  const family = parentName(item);
  const en = family
    ? `${item.name}. ${family}. ${item.section}, ${item.aisle}, ${bay}.`
    : `${item.name}. ${item.section}, ${item.aisle}, ${bay}.`;
  if (!isRegional(lang)) return { say: en, en };
  const name = local(spokenName, item.id, lang);
  const section = local(spokenSection, item.section, lang);
  const shelf = item.bay || item.position;
  if (lang === "ta") {
    return { say: `${name}. ${section}, ${item.aisle}, அலமாரி ${shelf}.`, en };
  }
  if (lang === "hi") {
    return { say: `${name}. ${section}, ${item.aisle}, शेल्फ ${shelf}.`, en };
  }
  if (lang === "te") {
    return { say: `${name}. ${section}, ${item.aisle}, షెల్ఫ్ ${shelf}.`, en };
  }
  if (lang === "kn") {
    return { say: `${name}. ${section}, ${item.aisle}, ಶೆಲ್ಫ್ ${shelf}.`, en };
  }
  return { say: `${name}. ${section}, ${item.aisle}, ഷെൽഫ് ${shelf}.`, en };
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
  if (lang === "ml") {
    return `${local(spokenName, parent.id, "ml")}. ${kids.length} ഇരം ഉണ്ട്: ${localNames}. ഏതാണ്?`;
  }
  if (lang === "te") {
    return `${local(spokenName, parent.id, "te")}. ${kids.length} రకాలు ఉన్నాయి: ${localNames}. ఏది?`;
  }
  if (lang === "kn") {
    return `${local(spokenName, parent.id, "kn")}. ${kids.length} ಬಗೆ ಇದೆ: ${localNames}. ಯಾವುದು?`;
  }
  return en;
}

function againLine(lang) {
  if (lang === "hi") return "एक बार फिर बोलिए.";
  if (lang === "ta") return "இன்னொரு தடவை சொல்லுங்க.";
  if (lang === "ml") return "ഒരിക്കൽ കൂടി പറയൂ.";
  if (lang === "te") return "మళ్ళీ చెప్పండి.";
  if (lang === "kn") return "ಇನ್ನೊಮ್ಮೆ ಹೇಳಿ.";
  return "Say the item again.";
}

// ASR leftovers / phone words / UI verbs — never treat as grocery SKUs.
const nonProductWords = new Set([
  "translate", "translation", "translator", "else", "whatever", "actually", "basically",
  "continue", "repeat", "louder", "volume", "mute", "unmute", "wifi", "bluetooth",
  "chrome", "google", "assistant", "siri", "alexa", "weather", "time", "joke", "song",
  "music", "youtube", "whatsapp", "instagram", "facebook", "call", "message", "open",
  "close", "start", "thank", "thanks", "sorry", "excuse", "wait", "hold", "moment",
  "huh", "what", "pardon", "again", "hear", "nothing", "random", "asdf", "qwerty",
  "misc", "option", "options", "settings", "menu", "okay", "please", "something",
  "anything", "everything", "someone", "anyone", "somewhere", "somehow", "maybe",
  "really", "very", "still", "also", "just", "like", "kind", "sort", "type",
  "thing", "things", "stuff", "issue", "problem", "error", "test", "testing",
  "demo", "example", "sample", "voice", "mic", "microphone", "speech", "listen",
  "listening", "hearing", "heard", "sound", "audio", "browser", "phone", "mobile",
  "screen", "button", "click", "tap", "type", "typing", "keyboard", "app", "apps",
  "next", "previous", "back", "forward", "more", "less", "other", "another",
  "this", "that", "these", "those", "here", "there", "now", "then", "when",
  "why", "how", "who", "which", "whose", "whom", "yes", "yeah", "yep", "nope",
  "translate", "subtitle", "captions", "meaning", "means", "define", "definition",
  "explain", "explanation", "question", "answer", "reply", "respond", "response",
  "command", "commands", "control", "system", "update", "upgrade", "download",
  "upload", "search", "google", "bing", "chat", "chatgpt", "gpt", "ai",
  "wait", "waiting", "loading", "ready", "done", "finish", "finished", "complete",
  "cancel", "cancelled", "skip", "stop", "paused", "pause", "resume",
  "volume", "louder", "softer", "slower", "faster", "clearer", "clear",
  "repeat", "again", "once", "twice", "thrice", "pardon", "excuse",
  "thanks", "thank", "welcome", "bye", "goodbye", "later", "morning", "evening",
  "today", "tomorrow", "yesterday", "week", "month", "year",
  "money", "cash", "card", "wallet", "account", "password", "otp", "login",
  "else", "otherwise", "instead", "anyway", "anyhow", "whatsoever",
  "are", "you", "your", "yourself", "recommend", "recommends", "suggestion", "suggest",
  "cheapest", "expensive", "cheaper", "costly", "best", "worst", "total", "grand",
  "over", "script", "alert", "undefined", "null", "none", "nada", "stock", "stocks",
  "louder", "softer", "volume", "aisle", "aisles", "map", "qr", "code",
  "packet", "packets", "vaanganum", "vanganum", "wanganum", "wantanum", "vaanga", "vanga",
  "venum", "venu", "want", "wanna", "needed", "need",
]);

function contentWords(text) {
  // Use clean() not fold() — fold() collapses "aam" → "am" and drops mango asks.
  const skip = new Set([
    ...fillers,
    ...nonProductWords,
    "kahan", "kaha", "where", "find", "have", "need", "want", "show", "get",
    "hai", "he", "ho", "the", "for", "item", "items",
    "hindi", "tamil", "english", "hinglish", "malayalam", "language", "languages",
    "speak", "talk", "bhasha", "mozhi",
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

function looksLikeProductName(name) {
  const value = clean(name);
  if (!value || value.length < 3) return false;
  if (nonProductWords.has(value) || fillers.includes(value)) return false;
  if (/^(.)\1{2,}$/.test(value)) return false;
  // Keyboard-smash / no vowel tokens are almost never grocery names in this catalog.
  if (value.length >= 4 && !/[aeiouy]/.test(value) && !/[\u0B80-\u0BFF\u0900-\u097F\u0D00-\u0D7F]/.test(value)) {
    return false;
  }
  if (/ing$|tion$|sion$|ness$|ment$|able$|ible$|ously$|ally$/.test(value) && value.length >= 7) {
    return false;
  }
  return true;
}

function isPoliteAside(text) {
  return matchesAny(text, [
    /\b(thanks|thank you|thanku|thx)\b/,
    /\b(sorry|excuse me|my bad)\b/,
    /\b(please wait|hold on|one moment|wait a (sec|second|minute))\b/,
    /\b(ok(ay)? wait)\b/,
    /\b(bye|goodbye|good bye|see you|cya)\b/,
  ]);
}

function isUnclearAsk(text) {
  const value = clean(text);
  if (!value) return true;
  if (spokenAmount(value) != null || isYes(value) || isNo(value)) return false;
  if (matchesAny(value, [
    /^(else|what|huh|hmm+|erm+|uh+|ah+|oh+)$/,
    /\b(say again|come again|pardon|repeat( that)?|didn'?t (catch|hear)|not hear|louder|volume|translate|translation)\b/,
    /\b(what did you say|i (didn'?t|did not) (get|catch|hear))\b/,
  ])) return true;
  const name = askedName(value);
  if (!name) {
    // Only non-product / filler words left after cleaning.
    const tokens = value.split(" ").filter((word) => word.length >= 3);
    return tokens.length > 0 && tokens.every((word) => nonProductWords.has(word) || fillers.includes(word));
  }
  return !looksLikeProductName(name);
}

function isOffTopicAsk(text) {
  const spoken = clean(text);
  if (!spoken) return false;
  if (isPoliteAside(spoken) || isGreet(spoken) || isHelp(spoken) || isBrowse(spoken) || isBillAsk(spoken) || isClearBill(spoken) || isPayAsk(spoken) || isPaidAsk(spoken) || isPriceAsk(spoken) || isStockAsk(spoken) || isCancel(spoken) || isRemoveAsk(spoken) || isFromEntrance(spoken)) return false;
  if (matchZone(spoken) || isCategoryListAsk(spoken)) return false;
  if (isFindAsk(spoken)) {
    if (findHits(spoken).length || findHits(hear(spoken)).length) return false;
    const name = askedName(spoken);
    if (!name || groceryName(name)) return false;
    return true;
  }
  if (/^not an item$/.test(spoken)) return true;
  const words = spoken.split(" ").filter(Boolean);
  if (words.length >= 2 && isUnclearAsk(spoken)) return true;
  return words.length === 1 && /^(laptop|weather|joke|music|phone|charger)$/.test(words[0]);
}

function unclearLine(lang) {
  const en = "That is not what this voice shopper is intended for. I find a grocery's aisle, price, and stock, and I can add it to your bill.";
  if (lang === "ta") {
    return {
      say: "இது இந்த குரல் கடைக்காரரின் வேலை இல்லை. நான் ஒரு பொருளின் அலமாரி, விலை, ஸ்டாக் சொல்லி பில்லில் சேர்ப்பேன்.",
      en,
      location: null,
      added: null,
    };
  }
  if (lang === "hi") {
    return {
      say: "यह इस वॉइस शॉपर का काम नहीं है. मैं सामान की गली, कीमत और स्टॉक बताता हूँ, और बिल में जोड़ सकता हूँ.",
      en,
      location: null,
      added: null,
    };
  }
  if (lang === "ml") {
    return {
      say: "ഇത് ഈ വോയ്സ് ഷോപ്പറിന്റെ ജോലി അല്ല. ഞാൻ സാധനത്തിന്റെ ആറി, വില, സ്റ്റോക്ക് പറയും, ബില്ലിൽ ചേർക്കും.",
      en,
      location: null,
      added: null,
    };
  }
  if (lang === "te") {
    return {
      say: "ఇది ఈ వాయిస్ షాపర్ పని కాదు. నేను సామాను షెల్ఫ్, ధర, స్టాక్ చెప్తాను, బిల్లులో చేరుస్తాను.",
      en,
      location: null,
      added: null,
    };
  }
  if (lang === "kn") {
    return {
      say: "ಇದು ಈ ವಾಯ್ಸ್ ಶಾಪರ್ ಕೆಲಸ ಅಲ್ಲ. ನಾನು ಸಾಮಾನಿನ ಸಾಲು, ಬೆಲೆ, ಸ್ಟಾಕ್ ಹೇಳಿ ಬಿಲ್ಲಿಗೆ ಸೇರಿಸುತ್ತೇನೆ.",
      en,
      location: null,
      added: null,
    };
  }
  return { say: en, en, location: null, added: null };
}

function asideLine(lang) {
  const en = "No problem. When you're ready, say a grocery item — like onion, milk, or rice.";
  if (lang === "ta") {
    return {
      say: "பரவாயில்லை. தயார் ஆனதும் ஒரு பொருள் சொல்லுங்க — வெங்காயம், பால், அரிசி மாதிரி.",
      en,
      location: null,
      added: null,
    };
  }
  if (lang === "hi") {
    return {
      say: "कोई बात नहीं. जब तैयार हो, कोई चीज़ बोलो — प्याज, दूध या चावल.",
      en,
      location: null,
      added: null,
    };
  }
  if (lang === "ml") {
    return {
      say: "പ്രശ്നമില്ല. തയ്യാറായാൽ ഒരു സാധനം പറയൂ — സവാള, പാൽ, അരി.",
      en,
      location: null,
      added: null,
    };
  }
  if (lang === "te") {
    return {
      say: "పర్వాలేదు. సిద్ధమైతే ఒక సామాను చెప్పండి — ఉల్లిపాయ, పాలు, బియ్యం.",
      en,
      location: null,
      added: null,
    };
  }
  if (lang === "kn") {
    return {
      say: "ಪರವಾಗಿಲ್ಲ. ಸಿದ್ಧವಾದಾಗ ಒಂದು ಸಾಮಾನು ಹೇಳಿ — ಈರುಳ್ಳಿ, ಹಾಲು, ಅಕ್ಕಿ.",
      en,
      location: null,
      added: null,
    };
  }
  return { say: en, en, location: null, added: null };
}

function namedGrocery(text, raw) {
  return groceryName(text) || groceryName(raw) || "";
}

function trustedName(name) {
  const value = String(name || "").replace(/[^a-zA-Z\s-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
  if (value.length < 3) return "";
  return value;
}

function unknownItem(lang, name, trusted = false) {
  const grocery = trusted ? trustedName(name) : groceryName(name);
  if (!grocery) return unclearLine(lang);
  const shown = grocery.charAt(0).toUpperCase() + grocery.slice(1);
  const en = `${shown} is not present in the shop.`;
  if (lang === "ta") {
    const say = `${shown} இந்த கடையில் இல்லை.`;
    return { say, en, location: null, added: null };
  }
  if (lang === "hi") {
    const say = `${shown} इस दुकान में नहीं है.`;
    return { say, en, location: null, added: null };
  }
  if (lang === "ml") {
    const say = `${shown} ഈ കടയിൽ ഇല്ല.`;
    return { say, en, location: null, added: null };
  }
  if (lang === "te") {
    const say = `${shown} ఈ దుకాణంలో లేదు.`;
    return { say, en, location: null, added: null };
  }
  if (lang === "kn") {
    const say = `${shown} ಈ ಅಂಗಡಿಯಲ್ಲಿ ಇಲ್ಲ.`;
    return { say, en, location: null, added: null };
  }
  return { say: en, en, location: null, added: null };
}

function shopItems() {
  return catalog.filter((item) => {
    if (item.parentId) return false;
    if (sellable(item)) return true;
    return sellableDescendants(item).length > 0;
  });
}

export function categoryAsk(text) {
  const spoken = clean(text);
  const heard = hear(text);
  if (!matchZone(spoken) && !matchZone(heard)) return false;
  return !findHits(spoken).length && !findHits(heard).length;
}

function categoryLocation(zone, row = "") {
  const letter = zone.id.length === 1 ? zone.id : "";
  const pin = zoneRowPin(zone.id, row);
  const rowLabel = row ? row.replace(/\s*&\s*/g, " and ") : "";
  return {
    id: pin ? `row-${zone.id}-${rowLabel.toLowerCase().replace(/\s+/g, "-")}` : `zone-${zone.id}`,
    name: rowLabel || zone.name,
    section: zone.name,
    aisle: letter || zone.name,
    bay: pin?.bay || "",
    position: letter ? `aisle ${letter}${pin?.bay ? `, bay ${pin.bay}` : ""}` : zone.name,
    stock: 1,
    zoneId: pin ? null : zone.id,
    pinId: pin?.pinId || "",
    price: null,
    unit: "",
    byWeight: false,
  };
}

function categoryLine(zone, lang, row = "") {
  const letter = zone.id.length === 1 ? zone.id : "";
  const pin = zoneRowPin(zone.id, row);
  const rowLabel = row ? row.replace(/\s*&\s*/g, " and ") : "";
  let en;
  if (rowLabel) {
    en = letter
      ? `${rowLabel} is in ${zone.name}, aisle ${letter}${pin?.bay ? `, bay ${pin.bay}` : ""}.`
      : `${rowLabel} is in ${zone.name}.`;
    return { say: en, en, location: categoryLocation(zone, row), added: null };
  }
  en = letter ? `${zone.name} is aisle ${letter}.` : `${zone.name} is along the back of the shop.`;
  const say = lang === "ta"
    ? (letter ? `${zone.name} அலமாரி ${letter}.` : `${zone.name} கடையின் பின்புறம்.`)
    : lang === "hi"
      ? (letter ? `${zone.name} गलियारा ${letter} है.` : `${zone.name} दुकान के पीछे है.`)
      : lang === "ml"
        ? (letter ? `${zone.name} ആറി ${letter}.` : `${zone.name} കടയുടെ പിന്നിലാണ്.`)
        : lang === "te"
          ? (letter ? `${zone.name} వరుస ${letter}.` : `${zone.name} దుకాణం వెనుక ఉంది.`)
          : lang === "kn"
            ? (letter ? `${zone.name} ಸಾಲು ${letter}.` : `${zone.name} ಅಂಗಡಿಯ ಹಿಂಭಾಗದಲ್ಲಿದೆ.`)
            : en;
  return { say, en, location: categoryLocation(zone, row), added: null };
}

function finishCategoryNav(session, side, zone, row, lang) {
  session.entrance = side;
  session.pending = null;
  const line = categoryLine(zone, lang, row);
  const door = doorStart(side, lang);
  return {
    ...line,
    say: `${door.say} ${line.say}`,
    en: `${door.en} ${line.en}`,
    entrance: side,
    fromEntrance: true,
  };
}

function categoryList(lang) {
  const zones = floorZones();
  const en = `The categories are ${zones.map((zone) => (zone.id.length === 1 ? `${zone.name}, aisle ${zone.id}` : zone.name)).join("; ")}.`;
  const shelf = zones.map((zone) => ({
    id: `zone-${zone.id}`,
    name: zone.name,
    localName: zone.name,
    section: zone.name,
    aisle: zone.id.length === 1 ? zone.id : zone.name,
    stock: 1,
  }));
  return { say: en, en, location: null, added: null, shelf };
}

function isCategoryListAsk(text) {
  return /\b(categor(y|ies)|sections|aisles)\b/.test(clean(text)) && !matchZone(text);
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
    /^else$/,
    /\bwhat (else )?(do you )?have\b/,
    /\bwhat('s| is) in (the )?store\b/,
    /\bwhat (items|products|things)\b/,
    /\bwhat (are|is) available\b/,
    /\bwhat('s| is) available (in|at) (the )?store\b/,
    /\bavailable in (the )?store\b/,
    /\b(show|list|tell) (me )?(the )?(items|products|catalog|list|store)\b/,
    /\bavailable items\b/,
    /\bin (the )?store (what|items)\b/,
    /\bkya kya\b/,
    /\b(kaun|kon)\s+kaun\b/,
    /\b(kaunse|kaunsi|kaunsa|konsa|konsi)\b/,
    /\bkya available\b/,
    /\bkya (sab )?(available|hai|hain|hein)\b/,
    /\b(dukaan|dukan|dookan|dokaan)\b.*\b(kya|kaun|kon|items?|saman|cheezein|cheez|vastu|maal)\b/,
    /\b(kya|kaun|kon)\b.*\b(dukaan|dukan|dookan|dokaan)\b/,
    /\b(store|shop)\s*(mein|me|mai|main)\b.*\b(kya|kaun|kon|items?|saman|cheezein|cheez|vastu)\b/,
    /\b(items?|saman|cheezein|cheezien|cheez|vastu|products?)\b.*\b(hain|hai|hein|present|available|maujood|mojood|uplabdh|milta|milte|milega)\b/,
    /\bwhat are the items\b/,
    /\bitems present\b/,
    /\baukath\b/,
    // "Enna Enna items irukku shop la" and close romanized Tamil browses.
    /\benna(\s+enna)?\b.*\b(iruku|irukku|irukka|irukarthu|available|items?|products?)\b/,
    /\b(iruku|irukku|irukka)\b.*\b(shop|store|kadai)\b/,
    /\b(shop|store|kadai)\s*la\b.*\b(enna|iruku|irukku|ethu)\b/,
    /\benna(\s+enna)?\b.*\b(shop|store|kadai)\s*la\b/,
    /\bkadai(yil|la)? enna\b/,
    /\bstore la enna\b/,
    /\bshop la enna\b/,
    /\bkadaiyil (enna|ethu)\b/,
    /\bmenu (enna|kya)\b/,
    /\bentha\b.*\bundu\b/,
    /\bkadayil entha\b/,
    /\bentha ellam undo\b/,
    /\bkadayil enthu\b/,
    /என்னென்ன|என்ன இருக்கு|கடையில் என்ன/,
    /क्या क्या|कौन कौन|दुकान में|सामान|चीज़ें|चीजें|उपलब्ध|मौजूद/,
    /എന്തൊക്കെ|എന്തുണ്ട്|കടയിൽ എന്ത്/,
    /\b(em emi|emi undi|em undi|shop lo em|dukaan lo em)\b/,
    /\b(enu enu|enu ide|angadiyalli enu|angadiyalli)\b/,
    /ఏముంది|దుకాణంలో ఏమి/,
    /ಏನಿದೆ|ಅಂಗಡಿಯಲ್ಲಿ/,
  ]);
}

function isHelp(text) {
  return matchesAny(text, [
    /\bhelp\b/,
    /\bwhat can you do\b/,
    /\bwho are you\b/,
    /\bwhat are you\b/,
    /\bhow (do|does|to) (this|it) work\b/,
    /\bhow to use\b/,
    /\brecommend\b/,
    /\bsuggest(ion|ions| something)?\b/,
    /\b(what'?s|what is) the cheapest\b/,
    /\bcheapest\b/,
    /\bout of stock( items)?\b/,
    /\budiyavum\b/,
    /\bmadhiri sol\b/,
    /\bmadad\b/,
  ]);
}

function isGuideAsk(text) {
  // Language names / "speak Hindi" — not grocery items.
  // Avoid \\b around Indic script; JS word boundaries are ASCII-only.
  return matchesAny(text, [
    /^(hindi|tamil|english|hinglish|malayalam)$/,
    /\b(speak|talk|reply|answer|switch)\b.*\b(hindi|tamil|english|malayalam)\b/,
    /\b(hindi|tamil|english|malayalam)\b.*\b(speak|talk|please|mein|me|la|lo)\b/,
    /\bin (hindi|tamil|english|malayalam)\b/,
    /\b(language|languages|bhasha|mozhi)\b/,
    /\bcan you (speak|talk|understand)\b/,
    /\b(which|what) language\b/,
    /हिंदी|हिन्दी/,
    /अंग्रेजी/,
    /தமிழ/,
    /பேசு|சொல்லு/,
    /भाषा/,
    /बोल[ोो]|बता[ओो]/,
    /மொழி/,
    /മലയാള/,
    /ഭാഷ/,
    /\b(telugu|kannada)\b/,
    /తెలుగు/,
    /ಕನ್ನಡ/,
  ]);
}

function preferredLangFrom(text) {
  const value = clean(text);
  if (/[\u0C00-\u0C7F]/.test(value) || /\btelugu\b/.test(value) || /తెలుగు/.test(text || "")) return "te";
  if (/[\u0C80-\u0CFF]/.test(value) || /\bkannada\b/.test(value) || /ಕನ್ನಡ/.test(text || "")) return "kn";
  if (/[\u0D00-\u0D7F]/.test(value) || /\bmalayalam\b/.test(value) || /മലയാള/.test(text || "")) return "ml";
  if (/[\u0B80-\u0BFF]/.test(value) || /\b(tamil|thamizh)\b/.test(value) || /தமிழ/.test(text || "")) return "ta";
  if (/[\u0900-\u097F]/.test(value) || /\bhindi\b/.test(value) || /हिंदी|हिन्दी/.test(text || "")) return "hi";
  if (/\benglish\b/.test(value) || /अंग्रेजी/.test(text || "")) return "en";
  return "";
}

function isGreet(text) {
  return matchesAny(text, [
    /^(hi|hello|hey|yo)\b/,
    /\bvanakkam\b/,
    /\bnamaste\b/,
    /\bnamaskar\b/,
    /\bnamaskaram\b/,
    /നമസ്കാരം/,
  ]);
}

function isClearBill(text) {
  return matchesAny(text, [
    /\b(clear|empty|reset)\s+(my\s+|the\s+)?bill\b/,
    /\bbill\s+(clear|empty|reset)\b/,
    /\bstart\s+over\b/,
    /\breset\s+(the\s+)?(trip|cart|bill|everything|all)\b/,
  ]);
}

function isRemoveAsk(text) {
  return matchesAny(text, [
    /\b(remove|delete|drop)\b/,
    /\btake\s+(it\s+|them\s+)?off\b/,
    /\b(remove|delete)\s+from\s+(the\s+|my\s+)?bill\b/,
  ]);
}

function isBillAsk(text) {
  if (isYes(text) || isNo(text) || isClearBill(text) || isRemoveAsk(text)) return false;
  if (/\b(add|serk|serth|jod|pay|upi|qr)\b/.test(text)) return false;
  return matchesAny(text, [
    /\b(my |the )?bill\b/,
    /\bbill total\b/,
    /\bmy total\b/,
    /\bwhat('s| is) (the |my )?total\b/,
    /\b(the |my )?total\b/,
    /\bgrand total\b/,
    /\bhow much (is|for) (my |the )?bill\b/,
    /\bwhat('s| is) (on )?my bill\b/,
    /\bshow (me )?(my |the )?bill\b/,
    /\bbill enna\b/,
    /\bbill kitna\b/,
  ]);
}

function isPaidAsk(text) {
  return matchesAny(text, [
    /\b(i have |i've |i )?paid\b/,
    /\bpayment (done|complete|completed|received)\b/,
    /\bupi (done|paid|success)\b/,
    /\bpanam (katti|pottuten|potuten)\b/,
    /\bpaise de diye\b/,
    /\bpayment ho gaya\b/,
  ]);
}

function isFromEntrance(text) {
  return matchesAny(text, [
    /\b(start|begin|reset).{0,24}\b(entrance|door)\b/,
    /\bfrom the (entrance|door)\b/,
    /\b(i am|i'm|im) at the (entrance|door)\b/,
    /\bback (at|to) the (entrance|door)\b/,
    /\bmap from the (entrance|door)\b/,
    /\b(vasal|vaasal).{0,12}(irundhu|lendhu)\b/,
    /\b(darwaza|darwaze) se\b/,
  ]);
}

function isPayConfirm(text) {
  return /^(yes|yeah|yep|ok|okay|haan|han|aam|ama|seri|sari|aano|athe|avunu|houdu|haudu)$/i.test(clean(text));
}

function isPayAsk(text) {
  if (isPaidAsk(text)) return false;
  return matchesAny(text, [
    /\bhow (do i |to )?pay\b/,
    /\bpayment\b/,
    /\bupi\b/,
    /\bqr\b/,
    /\bscan (to )?pay\b/,
    /\bpay\b/,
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
  if (isClearBill(text)) return false;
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
    /\bevide\b/,
    /\bekkada\b/,
    /\belli\b/,
    /\bfind\b/,
    /\blooking for\b/,
    /\bi need\b/,
    /\bi want\b/,
    /\bget me\b/,
    /\beng[ea]\b/,
    /എവിടെ/,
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
  const shelf = items.map((item) => ({
    id: item.id,
    name: item.name,
    localName: isRegional(lang) ? local(spokenName, item.id, lang) : item.name,
    section: item.section,
    aisle: item.aisle,
    stock: item.stock,
  }));
  if (isRegional(lang)) {
    const parts = sections.map((sec) => {
      const group = items.filter((item) => item.section === sec);
      return `${local(spokenSection, sec, lang)}: ${group.map((item) => local(spokenName, item.id, lang)).join(", ")}`;
    });
    let say;
    if (section) {
      if (lang === "ta") say = `${local(spokenSection, section, "ta")} பகுதியில் ${items.map((item) => local(spokenName, item.id, "ta")).join(", ")} இருக்கு.`;
      else if (lang === "hi") say = `${local(spokenSection, section, "hi")} में ${items.map((item) => local(spokenName, item.id, "hi")).join(", ")} हैं.`;
      else if (lang === "te") say = `${local(spokenSection, section, "te")} విభాగంలో ${items.map((item) => local(spokenName, item.id, "te")).join(", ")} ఉన్నాయి.`;
      else if (lang === "kn") say = `${local(spokenSection, section, "kn")} ವಿಭಾಗದಲ್ಲಿ ${items.map((item) => local(spokenName, item.id, "kn")).join(", ")} ಇದೆ.`;
      else say = `${local(spokenSection, section, "ml")} വിഭാഗത്തിൽ ${items.map((item) => local(spokenName, item.id, "ml")).join(", ")} ഉണ്ട്.`;
    } else if (lang === "ta") say = `இந்த கடையில் ${parts.join(". ")}.`;
    else if (lang === "hi") say = `इस दुकान में ${parts.join(". ")}.`;
    else if (lang === "te") say = `ఈ దుకాణంలో ${parts.join(". ")}.`;
    else if (lang === "kn") say = `ಈ ಅಂಗಡಿಯಲ್ಲಿ ${parts.join(". ")}.`;
    else say = `ഈ കടയിൽ ${parts.join(". ")}.`;
    return { say, en, location: null, added: null, shelf };
  }
  return { say: en, en, location: null, added: null, shelf };
}

function helpLine(lang) {
  const en = "I can find a grocery item's aisle, check stock and price, list what is in the store, build your bill, and take payment with Razorpay. Speak an item name - for example onion, vengayam, pyaaz, ullipaya, or eerulli - in English, Tamil, Hindi, Malayalam, Telugu, or Kannada. I am not a language product; say the grocery you need.";
  if (lang === "ta") {
    return {
      say: "நான் பொருளின் இடம், ஸ்டாக், விலை சொல்லுவேன். கடையில் என்ன இருக்கு, பில், Razorpay பணம் எல்லாம் உதவும். வெங்காயம், பால், அரிசி மாதிரி ஒரு பொருள் சொல்லுங்க. English, தமிழ், Hindi-ல பேசலாம். Hindiன்னு மட்டும் சொன்னா பொருள் இல்லை — என்ன வேணுமோ அதை சொல்லுங்க.",
      en,
      location: null,
      added: null,
    };
  }
  if (lang === "hi") {
    return {
      say: "मैं चीज़ का गलियारा, स्टॉक और भाव बता सकता हूँ. दुकान में क्या है, बिल, और Razorpay भुगतान भी। प्याज, दूध, चावल जैसी कोई चीज़ बोलो — अंग्रेज़ी, तमिल या हिंदी में। सिर्फ़ “हिंदी” बोलने से काम नहीं चलेगा; जो खरीदना है वो बोलो.",
      en,
      location: null,
      added: null,
    };
  }
  if (lang === "ml") {
    return {
      say: "ഞാൻ സാധനത്തിന്റെ വരി, സ്റ്റോക്ക്, വില പറയാം. കടയിൽ എന്തുണ്ട്, ബിൽ, Razorpay പണമടയ്ക്കലും സഹായിക്കും. സവാള, പാൽ, അരി പോലെ ഒരു സാധനം പറയൂ — ഇംഗ്ലീഷ്, തമിഴ്, ഹിന്ദി അല്ലെങ്കിൽ മലയാളത്തിൽ.",
      en,
      location: null,
      added: null,
    };
  }
  if (lang === "te") {
    return {
      say: "నేను సామాను వరుస, స్టాక్, ధర చెబుతాను. దుకాణంలో ఏముంది, బిల్లు, Razorpay చెల్లింపు కూడా. ఉల్లిపాయ, పాలు, బియ్యం లాంటి సామాను చెప్పండి — ఇంగ్లీష్, తెలుగు, కన్నడలో.",
      en,
      location: null,
      added: null,
    };
  }
  if (lang === "kn") {
    return {
      say: "ನಾನು ಸಾಮಾನಿನ ಸಾಲು, ಸ್ಟಾಕ್, ಬೆಲೆ ಹೇಳುತ್ತೇನೆ. ಅಂಗಡಿಯಲ್ಲಿ ಏನಿದೆ, ಬಿಲ್, Razorpay ಪಾವತಿ ಕೂಡ. ಈರುಳ್ಳಿ, ಹಾಲು, ಅಕ್ಕಿ ಹೇಳಿ — ಇಂಗ್ಲಿಷ್, ತೆಲುಗು ಅಥವಾ ಕನ್ನಡದಲ್ಲಿ.",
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
  if (lang === "ml") {
    return { say: "നമസ്കാരം. ഒരു സാധനം പറയൂ, അല്ലെങ്കിൽ കടയിൽ എന്തുണ്ടെന്ന് ചോദിക്കൂ.", en, location: null, added: null };
  }
  if (lang === "te") {
    return { say: "నమస్కారం. ఒక సామాను చెప్పండి, లేదా దుకాణంలో ఏముందో అడగండి.", en, location: null, added: null };
  }
  if (lang === "kn") {
    return { say: "ನಮಸ್ಕಾರ. ಒಂದು ಸಾಮಾನು ಹೇಳಿ, ಅಥವಾ ಅಂಗಡಿಯಲ್ಲಿ ಏನಿದೆ ಎಂದು ಕೇಳಿ.", en, location: null, added: null };
  }
  return { say: en, en, location: null, added: null };
}

function paidReceipt(lang, session) {
  if (!billTotal(session)) {
    const en = "The bill is empty.";
    if (lang === "ta") return { say: "பில் காலி.", en, location: null, added: null };
    if (lang === "hi") return { say: "बिल खाली है.", en, location: null, added: null };
    if (lang === "ml") return { say: "ബിൽ ശൂന്യമാണ്.", en, location: null, added: null };
    if (lang === "te") return { say: "బిల్లు ఖాళీగా ఉంది.", en, location: null, added: null };
    if (lang === "kn") return { say: "ಬಿಲ್ ಖಾಲಿ ಇದೆ.", en, location: null, added: null };
    return { say: en, en, location: null, added: null };
  }
  return { ...payLine(lang, session), pay: true };
}

function payLine(lang, session) {
  const total = billTotal(session);
  const en = total
    ? `Your total is ${total} rupees. Opening Razorpay.`
    : "Add items to the bill, then say pay.";
  if (lang === "ta") {
    const say = total
      ? `மொத்தம் ${total} ரூபாய். Razorpay திறக்கும்.`
      : "முதலில் பில்லில் பொருள் சேருங்க. பிறகு pay சொல்லுங்க.";
    return { say, en, location: null, added: null };
  }
  if (lang === "hi") {
    const say = total
      ? `कुल ${total} रुपये. Razorpay खुल रहा है.`
      : "पहले बिल में चीज़ जोड़ें. फिर pay बोलो.";
    return { say, en, location: null, added: null };
  }
  if (lang === "ml") {
    const say = total
      ? `ആകെ ${total} രൂപ. Razorpay തുറക്കും.`
      : "ആദ്യം ബില്ലിൽ സാധനം ചേർക്കൂ. ശേഷം pay എന്ന് പറയൂ.";
    return { say, en, location: null, added: null };
  }
  if (lang === "te") {
    const say = total
      ? `మొత్తం ${total} రూపాయలు. Razorpay తెరుచుకుంటుంది.`
      : "ముందు బిల్లులో సామాను చేర్చండి. తర్వాత pay అనండి.";
    return { say, en, location: null, added: null };
  }
  if (lang === "kn") {
    const say = total
      ? `ಒಟ್ಟು ${total} ರೂಪಾಯಿ. Razorpay ತೆರೆಯುತ್ತದೆ.`
      : "ಮೊದಲು ಬಿಲ್ಲಿಗೆ ಸಾಮಾನು ಸೇರಿಸಿ. ನಂತರ pay ಎಂದು ಹೇಳಿ.";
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
    if (lang === "ml") {
      return {
        say: `${local(spokenName, item.id, "ml")}. ${kids.map((kid) => `${local(spokenName, kid.id, "ml")} ${kid.price} രൂപ`).join(", ")}. ഏതാണ്?`,
        en,
        location: null,
        added: null,
      };
    }
    if (lang === "te") {
      return {
        say: `${local(spokenName, item.id, "te")}. ${kids.map((kid) => `${local(spokenName, kid.id, "te")} ${kid.price} రూపాయలు`).join(", ")}. ఏది?`,
        en,
        location: null,
        added: null,
      };
    }
    if (lang === "kn") {
      return {
        say: `${local(spokenName, item.id, "kn")}. ${kids.map((kid) => `${local(spokenName, kid.id, "kn")} ${kid.price} ರೂಪಾಯಿ`).join(", ")}. ಯಾವುದು?`,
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
  if (lang === "ml") {
    return { say: `${local(spokenName, item.id, "ml")} ${item.price} രൂപ / ${unit}.`, en, location: item, added: null };
  }
  if (lang === "te") {
    return { say: `${local(spokenName, item.id, "te")} ${item.price} రూపాయలు / ${unit}.`, en, location: item, added: null };
  }
  if (lang === "kn") {
    return { say: `${local(spokenName, item.id, "kn")} ${item.price} ರೂಪಾಯಿ / ${unit}.`, en, location: item, added: null };
  }
  return { say: en, en, location: item, added: null };
}

function stockLine(item, lang) {
  if (!inStock(item)) return outOfStock(item, lang);
  if (!sellable(item)) {
    return {
      say: variantQuestion(item, lang),
      en: variantQuestion(item, "en"),
      location: guideLocation(item),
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
  if (lang === "ml") {
    return { say: `ഉണ്ട്. ${place.say} ${item.stock} സ്റ്റോക്ക്.`, en, location: item, added: null };
  }
  if (lang === "te") {
    return { say: `ఉంది. ${place.say} ${item.stock} స్టాక్.`, en, location: item, added: null };
  }
  if (lang === "kn") {
    return { say: `ಇದೆ. ${place.say} ${item.stock} ಸ್ಟಾಕ್.`, en, location: item, added: null };
  }
  return { say: en, en, location: item, added: null };
}

function cancelLine(lang) {
  const en = "Okay. Cancelled. Tell me the next item.";
  if (lang === "ta") return { say: "சரி. நிறுத்திட்டேன். அடுத்த பொருள் சொல்லுங்க.", en, location: null, added: null };
  if (lang === "hi") return { say: "ठीक है. रद्द कर दिया. अगली चीज़ बोलो.", en, location: null, added: null };
  if (lang === "ml") return { say: "ശരി. റദ്ദാക്കി. അടുത്ത സാധനം പറയൂ.", en, location: null, added: null };
  if (lang === "te") return { say: "సరే. ఆపేశాను. తర్వాత సామాను చెప్పండి.", en, location: null, added: null };
  if (lang === "kn") return { say: "ಸರಿ. ನಿಲ್ಲಿಸಿದೆ. ಮುಂದಿನ ಸಾಮಾನು ಹೇಳಿ.", en, location: null, added: null };
  return { say: en, en, location: null, added: null };
}

function specificMiss(text) {
  const words = contentWords(text);
  if (!words.length) return "";
  const value = clean(text);
  if (/\benergy drink\b/.test(value)) {
    const extra = words.filter((word) => word !== "energy" && word !== "drink");
    if (extra.length) return extra.slice(0, 3).join(" ");
  }
  if (words.length >= 2 && groceryName(words.join(" "))) return words.slice(0, 4).join(" ");
  return "";
}

export function detectIntent(raw, text, hits, session) {
  // Intent phrases use the original utterance. hear() strips where/kahan and would hide find-asks.
  const spoken = clean(raw);
  const normalized = clean(text || raw);
  const found = Array.isArray(hits) ? hits : [];
  if (/^not an item$/.test(spoken) || /^not an item$/.test(normalized)) return { intent: "unclear", entities: {} };
  const missing = spoken.match(/^missing:\s+(.+)$/) || normalized.match(/^missing:\s+(.+)$/);
  if (missing) return { intent: "unknown_item", entities: { name: missing[1].trim(), trusted: true } };
  if ((isFromEntrance(spoken) || isFromEntrance(normalized)) && !found.length) {
    return { intent: "from_entrance", entities: { side: entranceSide(spoken) || entranceSide(normalized) } };
  }
  if (session?.pending?.stage === "entrance" && !found.length) {
    return { intent: "pending_answer", entities: {} };
  }
  const here = herePoint(raw);
  if (here) return { intent: "here", entities: here };
  if (!found.length) {
    const zone = matchZone(spoken) || matchZone(normalized);
    if (zone) {
      return { intent: "category", entities: { zone: { id: zone.id, name: zone.name }, row: zone.row || "" } };
    }
    if (isCategoryListAsk(spoken) || isCategoryListAsk(normalized)) return { intent: "category_list", entities: {} };
  }
  if (isClearBill(spoken) || isClearBill(normalized)) return { intent: "clear_bill", entities: {} };
  if (isRemoveAsk(spoken) || isRemoveAsk(normalized)) {
    return { intent: "remove", entities: { items: found } };
  }
  if (isCancel(spoken) || isCancel(normalized)) return { intent: "cancel", entities: {} };
  if ((isGreet(spoken) || isGreet(normalized)) && !found.length) return { intent: "greet", entities: {} };
  if (isPoliteAside(spoken) || isPoliteAside(normalized)) return { intent: "aside", entities: {} };
  if (isHelp(spoken) || isHelp(normalized) || isGuideAsk(spoken) || isGuideAsk(normalized)) {
    return { intent: "help", entities: { lang: preferredLangFrom(raw) || preferredLangFrom(text) || "" } };
  }
  if (isBrowse(spoken) || isBrowse(normalized)) {
    return { intent: "browse", entities: { section: sectionOf(spoken) || sectionOf(normalized) } };
  }
  if (isPaidAsk(spoken) || isPaidAsk(normalized)) return { intent: "paid", entities: {} };
  if (isPayAsk(spoken) || isPayAsk(normalized)) return { intent: "pay", entities: {} };
  if (billTotal(session) > 0 && !session.pending && !session.openParentId
    && (isPayConfirm(spoken) || isPayConfirm(normalized))) {
    return { intent: "pay", entities: {} };
  }
  if (isBillAsk(spoken) || isBillAsk(normalized)) return { intent: "bill", entities: {} };
  if (found.length && (isPriceAsk(spoken) || isPriceAsk(normalized))) {
    return { intent: "price", entities: { items: found } };
  }
  if (found.length && (isStockAsk(spoken) || isStockAsk(normalized))) {
    return { intent: "stock", entities: { items: found } };
  }
  if (found.length) return { intent: "find", entities: { items: found } };
  const missed = specificMiss(normalized) || specificMiss(spoken);
  if (missed) return { intent: "unknown_item", entities: { name: missed, trusted: true } };
  if (isUnclearAsk(spoken) || isUnclearAsk(normalized)) {
    return { intent: "unclear", entities: {} };
  }
  if (isPriceAsk(spoken) || isStockAsk(spoken) || isFindAsk(spoken)
    || isPriceAsk(normalized) || isStockAsk(normalized) || isFindAsk(normalized)) {
    const name = askedName(text) || askedName(raw) || "";
    if (learnedBlocks(spoken) || learnedBlocks(normalized)) return { intent: "unclear", entities: {} };
    const grocery = namedGrocery(normalized, spoken) || namedGrocery(name, "");
    if (!grocery) return { intent: "unclear", entities: {} };
    return { intent: "unknown_item", entities: { name: grocery } };
  }
  if (session?.pending && (isYes(text) || isNo(text) || spokenAmount(text) != null)) {
    return { intent: "pending_answer", entities: {} };
  }
  if (contentWords(text).length || contentWords(raw).length) {
    if (learnedBlocks(spoken) || learnedBlocks(normalized)) return { intent: "unclear", entities: {} };
    const grocery = namedGrocery(normalized, spoken) || namedGrocery(askedName(text) || askedName(raw), "");
    if (!grocery) return { intent: "unclear", entities: {} };
    return { intent: "unknown_item", entities: { name: grocery } };
  }
  return { intent: "unclear", entities: {} };
}

function addedLine(lang) {
  if (lang === "hi") return "बिल में जोड़ दिया.";
  if (lang === "ta") return "பில்லில் சேர்த்தாச்சு.";
  if (lang === "ml") return "ബില്ലിൽ ചേർത്തു.";
  if (lang === "te") return "బిల్లులో చేర్చాను.";
  if (lang === "kn") return "ಬಿಲ್ಲಿಗೆ ಸೇರಿಸಿದೆ.";
  return "Added to the bill.";
}

function listedItem(item) {
  return catalog.find((row) => row.id === item.id) || item;
}

export function shortageReply(item, lang) {
  const live = listedItem(item);
  const unit = live.byWeight ? "kg" : live.unit;
  const left = live.stock;
  const name = local(spokenName, live.id, lang);
  const en = `Only ${left} ${unit} of ${live.name} is left. How much do you need?`;
  if (lang === "ta") return { say: `${name} ${left} ${unit} மட்டுமே இருக்கு. எவ்வளவு வேணும்?`, en, location: live, added: null };
  if (lang === "hi") return { say: `${name} सिर्फ़ ${left} ${unit} बचा है. कितना चाहिए?`, en, location: live, added: null };
  if (lang === "ml") return { say: `${name} ${left} ${unit} മാത്രമേ ഉള്ളൂ. എത്ര വേണം?`, en, location: live, added: null };
  if (lang === "te") return { say: `${name} ${left} ${unit} మాత్రమే ఉంది. ఎంత కావాలి?`, en, location: live, added: null };
  if (lang === "kn") return { say: `${name} ${left} ${unit} ಮಾತ್ರ ಉಳಿದಿದೆ. ಎಷ್ಟು ಬೇಕು?`, en, location: live, added: null };
  return { say: en, en, location: live, added: null };
}

function enoughStock(item, amount) {
  const live = catalog.find((row) => row.id === item.id);
  const stock = Number((live || item).stock);
  if (!Number.isFinite(stock)) return !live;
  return stock + 1e-9 >= amount;
}

function noneLeft(item) {
  const stock = Number(listedItem(item).stock);
  return Number.isFinite(stock) && stock <= 0;
}

export function unrecordedReply(item, lang) {
  const live = item ? listedItem(item) : null;
  const name = live ? local(spokenName, live.id, lang) : "";
  const en = live
    ? `${live.name} was left off the bill. The stock did not change.`
    : "That was left off the bill. The stock did not change.";
  if (lang === "ta") return { say: live ? `${name} பில்லில் சேர்க்கல. ஸ்டாக் மாறல.` : en, en, location: live, added: null };
  if (lang === "hi") return { say: live ? `${name} बिल में नहीं जोड़ा. स्टॉक नहीं बदला.` : en, en, location: live, added: null };
  if (lang === "ml") return { say: live ? `${name} ബില്ലിൽ ചേർത്തില്ല. സ്റ്റോക്ക് മാറിയില്ല.` : en, en, location: live, added: null };
  if (lang === "te") return { say: live ? `${name} బిల్లులో చేర్చలేదు. స్టాక్ మారలేదు.` : en, en, location: live, added: null };
  if (lang === "kn") return { say: live ? `${name} ಬಿಲ್ಲಿಗೆ ಸೇರಿಸಲಿಲ್ಲ. ಸ್ಟಾಕ್ ಬದಲಾಗಲಿಲ್ಲ.` : en, en, location: live, added: null };
  return { say: en, en, location: live, added: null };
}

export function noteIfFinished(result, item, stock, lang) {
  if (!result || !(Number(stock) <= 0)) return result;
  const gone = outOfStock(listedItem(item), lang);
  return {
    ...result,
    say: `${result.say} ${gone.say}`.trim(),
    en: `${result.en} ${gone.en}`.trim(),
    location: gone.location,
  };
}

function quantityAsk(lang) {
  if (lang === "hi") return "कितना चाहिए?";
  if (lang === "ta") return "எவ்வளவு வேணும்?";
  if (lang === "ml") return "എത്ര വേണം?";
  if (lang === "te") return "ఎంత కావాలి?";
  if (lang === "kn") return "ಎಷ್ಟು ಬೇಕು?";
  return "How much do you need?";
}

function confirmAsk(item, amount, lang) {
  const unit = item.byWeight ? "kg" : item.unit;
  const name = local(spokenName, item.id, lang);
  if (lang === "ta") return `${name}, ${amount} ${unit}. பில்லில் சேர்க்கவா?`;
  if (lang === "hi") return `${name}, ${amount} ${unit}. बिल में जोड़ूँ?`;
  if (lang === "ml") return `${name}, ${amount} ${unit}. ബില്ലിൽ ചേർക്കട്ടെ?`;
  if (lang === "te") return `${name}, ${amount} ${unit}. బిల్లులో చేర్చాలా?`;
  if (lang === "kn") return `${name}, ${amount} ${unit}. ಬಿಲ್ಲಿಗೆ ಸೇರಿಸಲೇ?`;
  return `${item.name}, ${amount} ${unit}. Add it to the bill?`;
}

function declinedLine(lang) {
  if (lang === "hi") return "बिल में नहीं जोड़ा.";
  if (lang === "ta") return "பில்லில் சேர்க்கல.";
  if (lang === "ml") return "ബില്ലിൽ ചേർത്തില്ല.";
  if (lang === "te") return "బిల్లులో చేర్చలేదు.";
  if (lang === "kn") return "ಬಿಲ್ಲಿಗೆ ಸೇರಿಸಲಿಲ್ಲ.";
  return "Left off the bill.";
}

function billSpeech(lines, lang) {
  if (!lines.length) {
    if (lang === "hi") return "बिल खाली है.";
    if (lang === "ta") return "பில் காலி.";
    if (lang === "ml") return "ബിൽ കാലിയാണ്.";
    if (lang === "te") return "బిల్లు ఖాళీగా ఉంది.";
    if (lang === "kn") return "ಬಿಲ್ ಖಾಲಿ ಇದೆ.";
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
  if (lang === "ml") {
    const parts = lines.map((line) => `${local(spokenName, line.id, "ml")}, ${line.amount} ${line.unit}, ${line.total} രൂപ`);
    return `ബിൽ. ${parts.join(". ")}. ആകെ ${total} രൂപ.`;
  }
  if (lang === "te") {
    const parts = lines.map((line) => `${local(spokenName, line.id, "te")}, ${line.amount} ${line.unit}, ${line.total} రూపాయలు`);
    return `బిల్లు. ${parts.join(". ")}. మొత్తం ${total} రూపాయలు.`;
  }
  if (lang === "kn") {
    const parts = lines.map((line) => `${local(spokenName, line.id, "kn")}, ${line.amount} ${line.unit}, ${line.total} ರೂಪಾಯಿ`);
    return `ಬಿಲ್. ${parts.join(". ")}. ಒಟ್ಟು ${total} ರೂಪಾಯಿ.`;
  }
  const parts = lines.map((line) => `${line.name}, ${line.amount} ${line.unit}, ${line.total} rupees`);
  return `Bill. ${parts.join(". ")}. Total ${total} rupees.`;
}

function lineFor(item, qty) {
  const amount = qty?.amount || 1;
  const unit = item.byWeight ? "kg" : item.unit;
  const total = Math.round(item.price * amount * 100) / 100;
  return {
    id: item.id,
    lineId: globalThis.crypto?.randomUUID?.() || `line-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name: item.name,
    amount,
    unit,
    price: item.price,
    total,
    byWeight: item.byWeight,
  };
}

export function createSession() {
  return { language: "en", openParentId: null, queue: [], bill: [], pending: null, entrance: null, stand: null };
}

function entranceQuestion(lang) {
  const en = "Left entrance or right entrance?";
  if (lang === "ta") return { say: "இடது வாசலா, வலது வாசலா?", en, location: null, added: null, askEntrance: true };
  if (lang === "hi") return { say: "बायाँ दरवाज़ा या दायाँ दरवाज़ा?", en, location: null, added: null, askEntrance: true };
  if (lang === "ml") return { say: "ഇടത് വാതിലോ, വലത് വാതിലോ?", en, location: null, added: null, askEntrance: true };
  if (lang === "te") return { say: "ఎడమ ద్వారమా, కుడి ద్వారమా?", en, location: null, added: null, askEntrance: true };
  if (lang === "kn") return { say: "ಎಡ ಬಾಗಿಲಾ, ಬಲ ಬಾಗಿಲಾ?", en, location: null, added: null, askEntrance: true };
  return { say: en, en, location: null, added: null, askEntrance: true };
}

function doorStart(side, lang) {
  const which = side === "right" ? "right" : "left";
  const en = `Starting from the ${which} entrance.`;
  if (lang === "ta") return { say: which === "right" ? "வலது வாசலிலிருந்து ஆரம்பிக்கிறேன்." : "இடது வாசலிலிருந்து ஆரம்பிக்கிறேன்.", en, location: null, added: null, fromEntrance: true, entrance: which };
  if (lang === "hi") return { say: which === "right" ? "दाएँ दरवाज़े से शुरू करते हैं." : "बाएँ दरवाज़े से शुरू करते हैं.", en, location: null, added: null, fromEntrance: true, entrance: which };
  if (lang === "ml") return { say: which === "right" ? "വലത് വാതിലിൽ നിന്ന് തുടങ്ങാം." : "ഇടത് വാതിലിൽ നിന്ന് തുടങ്ങാം.", en, location: null, added: null, fromEntrance: true, entrance: which };
  if (lang === "te") return { say: which === "right" ? "కుడి ద్వారం నుంచి మొదలు పెడతాం." : "ఎడమ ద్వారం నుంచి మొదలు పెడతాం.", en, location: null, added: null, fromEntrance: true, entrance: which };
  if (lang === "kn") return { say: which === "right" ? "ಬಲ ಬಾಗಿಲಿನಿಂದ ಆರಂಭಿಸೋಣ." : "ಎಡ ಬಾಗಿಲಿನಿಂದ ಆರಂಭಿಸೋಣ.", en, location: null, added: null, fromEntrance: true, entrance: which };
  return { say: en, en, location: null, added: null, fromEntrance: true, entrance: which };
}

function noteDoor(session, raw, text) {
  const side = entranceSide(raw) || entranceSide(text);
  if (side) session.entrance = side;
}

function needsDoor(session) {
  return !session.entrance && !(session.stand && Number.isFinite(session.stand.x));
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

function inOpenFamily(item, parent) {
  if (!item || !parent) return false;
  if (item.id === parent.id || item.parentId === parent.id) return true;
  if (parent.parentId && item.id === parent.parentId) return true;
  const mid = catalog.find((row) => row.id === item.parentId);
  return Boolean(mid && (mid.id === parent.id || mid.parentId === parent.id));
}

function changesSubject(intent) {
  return ["browse", "help", "greet", "aside", "bill", "pay", "paid", "cancel", "clear_bill", "remove", "find", "unknown_item", "from_entrance", "price", "stock", "category", "category_list"].includes(intent);
}

function holdForQuantity(item) {
  return { item, stage: "qty", amount: null };
}

function guideLocation(item) {
  const pins = sellableDescendants(item).filter((kid) => Number(kid.stock) > 0);
  const pin = pins[0] || sellableDescendants(item)[0] || item;
  return {
    id: item.id,
    name: item.name,
    section: pin.section || item.section,
    aisle: pin.aisle || item.aisle,
    bay: pin.bay || "",
    position: pin.position || "",
    stock: Number(pin.stock) > 0 ? Number(pin.stock) : 1,
    pinId: pin.id,
    price: null,
    unit: item.unit || "",
    byWeight: false,
    guide: true,
  };
}

function sellableDescendants(item) {
  const kids = childrenOf(item.id);
  const direct = kids.filter(sellable);
  if (direct.length) return direct;
  return kids.flatMap((kid) => childrenOf(kid.id).filter(sellable));
}

function brandsOf(item) {
  return childrenOf(item.id).filter((kid) => !sellable(kid) && childrenOf(kid.id).some(sellable));
}

function inStock(item) {
  const live = listedItem(item);
  const options = sellableDescendants(live);
  if (!sellable(live) && options.length) return options.some((kid) => Number(kid.stock) > 0);
  return Number(live.stock) > 0;
}

function outOfStock(item, lang) {
  const name = local(spokenName, item.id, lang);
  const say = lang === "ta"
    ? `${name} இப்போ கடையில் இல்லை. ஸ்டாக் முடிஞ்சிருச்சு.`
    : lang === "hi"
      ? `${name} अभी दुकान में नहीं है. स्टॉक खत्म हो गया है.`
      : lang === "ml"
        ? `${name} ഇപ്പോൾ കടയിൽ ഇല്ല. സ്റ്റോക്ക് തീർന്നു.`
        : lang === "te"
          ? `${name} ఇప్పుడు దుకాణంలో లేదు. స్టాక్ అయిపోయింది.`
          : lang === "kn"
            ? `${name} ಈಗ ಅಂಗಡಿಯಲ್ಲಿ ಇಲ್ಲ. ಸ್ಟಾಕ್ ಮುಗಿದಿದೆ.`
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

const toneLead = {
  polite: {
    en: "Of course.",
    ta: "சரிங்க.",
    hi: "जी, ज़रूर.",
    ml: "തീർച്ചയായും.",
    te: "సరేండి.",
    kn: "ಸರಿ.",
  },
  urgent: {
    en: "Right away.",
    ta: "உடனே.",
    hi: "अभी बताता हूँ.",
    ml: "ഉടനെ.",
    te: "వెంటనే.",
    kn: "ಈಗಲೇ.",
  },
  frustrated: {
    en: "I hear you.",
    ta: "புரியுது.",
    hi: "समझ गया.",
    ml: "മനസ്സിലായി.",
    te: "అర్థమైంది.",
    kn: "ಅರ್ಥ ಆಯ್ತು.",
  },
};

export function hearTone(text) {
  const value = clean(text);
  if (!value) return "plain";
  if (/\b(can'?t find|cannot find|still not|again and again|not finding|thedikitte|kedaikala|nahi mil|so annoying|romba neram)\b/.test(value)) {
    return "frustrated";
  }
  if (/\b(quick|quickly|fast|hurry|jaldi|seekiram|vegam|bega|tondaraga|urgent)\b/.test(value)) return "urgent";
  if (/\b(please|kindly|kripya|dayavu|meherbani|konjam|nandri|shukriya|dhanyavad|thanks|thank you)\b/.test(value)) {
    return "polite";
  }
  const words = value.split(/\s+/).filter(Boolean);
  if (words.length <= 2 && !/\b(where|what|how|kahan|evide|enna|ekkada)\b/.test(value)) return "brief";
  return "plain";
}

function colorReply(result, lang, tone) {
  const pack = toneLead[tone];
  if (!result || !pack) return result;
  const sayLead = pack[lang] || pack.en;
  const enLead = pack.en;
  const say = result.say || result.en || "";
  const en = result.en || say;
  if (!say || say.startsWith(sayLead)) return result;
  return { ...result, say: `${sayLead} ${say}`.trim(), en: `${enLead} ${en}`.trim() };
}

export function resolveUtterance(raw, session) {
  if (!session.tone) session.tone = hearTone(raw);
  const tone = session.tone;
  const result = resolveCore(raw, session);
  return colorReply(result, session.language, tone);
}

function resolveCore(raw, session) {
  const text = hear(raw);
  const detected = languageOf(raw);
  const looking = isFindAsk(clean(raw)) || isPriceAsk(clean(raw)) || isStockAsk(clean(raw));
  // Follow the shopper: regional sticks for short yes/qty, but a clear English ask switches to English.
  if (isRegional(detected)) {
    session.language = detected;
  } else if (shouldAdoptEnglish(raw)) {
    session.language = "en";
  } else if (!isRegional(session.language)) {
    session.language = "en";
  }
  const lang = session.language;
  if (!text && !clean(raw)) {
    return { say: againLine(lang), en: "Say the item again.", location: null, added: null };
  }

  const hits = mapHits(findHits(text || raw));
  noteDoor(session, raw, text || raw);
  const intent = detectIntent(raw, text || raw, hits, session);

  if (isOffTopicAsk(raw) || isOffTopicAsk(text || raw)) {
    session.pending = null;
    session.openParentId = null;
    session.queue = [];
    return unclearLine(lang);
  }

  if (intent.intent === "here") {
    const spot = intent.entities;
    if (spot.entrance) session.entrance = spot.entrance;
    const guided = session.pending?.item;
    const en = guided
      ? `You're at ${spot.name}. ${guided.name} is still ${guided.section}, bay ${guided.bay || guided.position}.`
      : `You're at ${spot.name}.`;
    return { say: en, en, location: null, added: null, here: spot };
  }

  if (session.pending?.stage === "entrance" && intent.intent !== "from_entrance") {
    if (intent.intent === "find" && hits.length) {
      session.queue = [];
      const item = hits[0];
      session.pending = { stage: "entrance", item, resume: session.pending.resume || "place" };
      return { ...entranceQuestion(lang), location: item };
    }
    if (changesSubject(intent.intent)) {
      session.pending = null;
      session.queue = [];
    } else {
      return answerPending(session, text || raw, lang);
    }
  }

  if (session.pending?.stage === "qty" || session.pending?.stage === "bill") {
    // A one-word yes such as Tamil "aam" confirms the open item. A longer ask,
    // including "aam kahan hai", is allowed to change the subject.
    const bareReply = !looking && /^(yes|yeah|yep|ok|okay|no|nope|haan|han|aam|ama|seri|sari|aano|athe|venda|vendam|illa|nahi|nahin|\d+(?:\.\d+)?(?:\s*(?:kg|kilo|litre|liter|l|pack))?)$/i.test(clean(raw));
    if (bareReply || spokenAmount(text) != null) return answerPending(session, text, lang);
    if (changesSubject(intent.intent)) {
      session.pending = null;
      session.queue = [];
    } else {
      // Mishears like "translate" while waiting for qty/yes — keep the pending ask.
      return answerPending(session, text, lang);
    }
  }

  if (intent.intent === "cancel") {
    session.pending = null;
    session.openParentId = null;
    session.queue = [];
    return cancelLine(lang);
  }
  if (intent.intent === "clear_bill") {
    session.bill = [];
    session.pending = null;
    session.openParentId = null;
    session.queue = [];
    const en = "Cleared the bill. Tell me the next item.";
    if (lang === "ta") {
      return { say: "பில்லை காலி பண்ணிட்டேன். அடுத்த பொருள் சொல்லுங்க.", en, location: null, added: null };
    }
    if (lang === "hi") {
      return { say: "बिल खाली कर दिया. अगली चीज़ बोलो.", en, location: null, added: null };
    }
    if (lang === "ml") {
      return { say: "ബിൽ ക്ലിയർ ചെയ്തു. അടുത്ത സാധനം പറയൂ.", en, location: null, added: null };
    }
    if (lang === "te") {
      return { say: "బిల్లు ఖాళీ చేశాను. తర్వాత సామాను చెప్పండి.", en, location: null, added: null };
    }
    if (lang === "kn") {
      return { say: "ಬಿಲ್ ಖಾಲಿ ಮಾಡಿದೆ. ಮುಂದಿನ ಸಾಮಾನು ಹೇಳಿ.", en, location: null, added: null };
    }
    return { say: en, en, location: null, added: null };
  }
  if (intent.intent === "remove") {
    const targets = intent.entities?.items || [];
    if (!targets.length) {
      const en = "Say which bill item to remove — for example remove onion.";
      if (lang === "ta") return { say: "எந்த பில் பொருளை நீக்கணும்னு சொல்லுங்க — உதாரணம் remove onion.", en, location: null, added: null };
      if (lang === "hi") return { say: "बिल से कौन सी चीज़ हटानी है बोलो — जैसे remove onion.", en, location: null, added: null };
      if (lang === "ml") return { say: "ബില്ലിൽ നിന്ന് ഏത് സാധനം നീക്കണം പറയൂ — ഉദാ remove onion.", en, location: null, added: null };
      if (lang === "te") return { say: "బిల్లు నుంచి ఏ సామాను తీయాలో చెప్పండి — ఉదాహరణ remove onion.", en, location: null, added: null };
      if (lang === "kn") return { say: "ಬಿಲ್ಲಿನಿಂದ ಯಾವ ಸಾಮಾನು ತೆಗೆಯಬೇಕು ಹೇಳಿ — ಉದಾ remove onion.", en, location: null, added: null };
      return { say: en, en, location: null, added: null };
    }
    const ids = new Set(targets.map((item) => item.id));
    const before = session.bill.length;
    session.bill = session.bill.filter((line) => !ids.has(line.id));
    if (session.bill.length === before) {
      const en = "That item is not on the bill.";
      if (lang === "ta") return { say: "அது பில்லில் இல்லை.", en, location: null, added: null };
      if (lang === "hi") return { say: "वह चीज़ बिल में नहीं है.", en, location: null, added: null };
      if (lang === "ml") return { say: "ആ സാധനം ബില്ലിൽ ഇല്ല.", en, location: null, added: null };
      if (lang === "te") return { say: "అది బిల్లులో లేదు.", en, location: null, added: null };
      if (lang === "kn") return { say: "ಅದು ಬಿಲ್ಲಿನಲ್ಲಿ ಇಲ್ಲ.", en, location: null, added: null };
      return { say: en, en, location: null, added: null };
    }
    return {
      say: billSpeech(session.bill, lang),
      en: billSpeech(session.bill, "en"),
      location: null,
      added: null,
    };
  }
  if (intent.intent === "category") {
    session.openParentId = null;
    session.queue = [];
    const { zone, row = "" } = intent.entities;
    if (needsDoor(session)) {
      session.pending = {
        stage: "entrance",
        item: categoryLocation(zone, row),
        resume: "category",
        zone,
        row,
      };
      return entranceQuestion(lang);
    }
    session.pending = null;
    return categoryLine(zone, lang, row);
  }
  if (intent.intent === "category_list") {
    session.pending = null;
    session.openParentId = null;
    session.queue = [];
    return categoryList(lang);
  }
  if (intent.intent === "from_entrance") {
    session.openParentId = null;
    session.queue = [];
    const waiting = session.pending?.stage === "entrance" ? session.pending.item : null;
    const spokenSide = intent.entities.side || entranceSide(raw) || entranceSide(text || raw);
    if (waiting) {
      if (!spokenSide) {
        session.pending = { stage: "entrance", item: waiting, resume: session.pending.resume || "place" };
        return { ...entranceQuestion(lang), location: waiting, fromEntrance: true };
      }
      if (session.pending?.resume === "category" && session.pending.zone) {
        return finishCategoryNav(session, spokenSide, session.pending.zone, session.pending.row || "", lang);
      }
      session.entrance = spokenSide;
      session.pending = holdForQuantity(waiting);
      const ask = quantityQuestion(waiting, lang);
      const door = doorStart(spokenSide, lang);
      return {
        ...ask,
        say: `${door.say} ${ask.say}`,
        en: `${door.en} ${ask.en}`,
        entrance: spokenSide,
        fromEntrance: true,
      };
    }
    const side = spokenSide || session.entrance;
    if (!side) {
      session.pending = { stage: "entrance", item: null, resume: "reset" };
      session.stand = null;
      return { ...entranceQuestion(lang), fromEntrance: true };
    }
    session.entrance = side;
    session.pending = null;
    session.stand = null;
    return doorStart(side, lang);
  }
  if (intent.intent === "greet") return greetLine(lang);
  if (intent.intent === "aside") return asideLine(lang);
  if (intent.intent === "unclear" || intent.intent === "clarify") {
    session.openParentId = null;
    return unclearLine(lang);
  }
  if (intent.intent === "help") {
    const guideLang = intent.entities?.lang || lang;
    if (guideLang === "ta" || guideLang === "hi" || guideLang === "ml" || guideLang === "te" || guideLang === "kn" || guideLang === "en") {
      session.language = guideLang;
    }
    return helpLine(session.language);
  }
  if (intent.intent === "browse") return catalogSummary(lang, intent.entities.section || "");
  if (intent.intent === "paid") return paidReceipt(lang, session);
  if (intent.intent === "pay") return { ...payLine(lang, session), pay: billTotal(session) > 0 };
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
  if (intent.intent === "unknown_item") {
    session.pending = null;
    session.openParentId = null;
    session.queue = [];
    return unknownItem(lang, intent.entities.name || askedName(text), Boolean(intent.entities.trusted));
  }

  if (session.openParentId) {
    const parent = catalog.find((item) => item.id === session.openParentId);
    const outside = parent ? hits.filter((item) => !inOpenFamily(item, parent)) : hits;
    if (!parent || outside.length) {
      session.openParentId = null;
      session.queue = [];
    }
  }

  if (session.openParentId) {
    const parent = catalog.find((item) => item.id === session.openParentId);
    const chosen = hits.find((item) => item.parentId === parent.id) || hits.find((item) => item.id === parent.id && sellable(item));
    if (chosen && !sellable(chosen) && childrenOf(chosen.id).some(sellable)) {
      session.openParentId = chosen.id;
      return {
        say: variantQuestion(chosen, lang),
        en: variantQuestion(chosen, "en"),
        location: guideLocation(chosen),
        added: null,
      };
    }
    if (chosen && sellable(chosen)) {
      session.openParentId = null;
      if (!inStock(chosen)) return outOfStock(chosen, lang);
      if (needsDoor(session)) {
        session.pending = { stage: "entrance", item: chosen, resume: "place" };
        return entranceQuestion(lang);
      }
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
      location: guideLocation(parent),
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

function doorSide(text) {
  const strict = entranceSide(text);
  if (strict) return strict;
  const raw = String(text || "").toLowerCase();
  const right = /\b(right|valathu|valath|valadhu|dahina|dahine|dayan)\b|வலது|दायां|दायाँ|दाएं|दायें|വലത്|కుడి|ಬಲ/.test(raw);
  const left = /\b(left|idathu|idath|edathu|edam|bayen|bayein|bayan|baaya|baayen)\b|இடது|बायां|बायाँ|बाएं|बायें|ഇടത്|ఎడమ|ಎಡ/.test(raw);
  if (left && right) return null;
  if (left) return "left";
  if (right) return "right";
  return null;
}

function answerPending(session, text, lang) {
  const pending = session.pending;
  const item = pending.item;
  if (pending.stage === "entrance") {
    const side = doorSide(text);
    if (!side) return entranceQuestion(lang);
    session.entrance = side;
    if (!item) {
      session.pending = null;
      return doorStart(side, lang);
    }
    if (pending.resume === "category" && pending.zone) {
      return finishCategoryNav(session, side, pending.zone, pending.row || "", lang);
    }
    session.pending = holdForQuantity(item);
    const ask = quantityQuestion(item, lang);
    const door = doorStart(side, lang);
    return {
      ...ask,
      say: `${door.say} ${ask.say}`,
      en: `${door.en} ${ask.en}`,
      entrance: side,
      fromEntrance: true,
    };
  }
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
    if (!enoughStock(item, amount)) {
      if (noneLeft(item)) {
        session.pending = null;
        return outOfStock(listedItem(item), lang);
      }
      return shortageReply(item, lang);
    }
    pending.stage = "bill";
    pending.amount = amount;
    return confirmQuestion(item, amount, lang);
  }
  if (!mangledBillYes(text)) {
    return confirmQuestion(item, pending.amount, lang);
  }
  if (!enoughStock(item, pending.amount)) {
    if (noneLeft(item)) {
      session.pending = null;
      return outOfStock(listedItem(item), lang);
    }
    session.pending = holdForQuantity(item);
    return shortageReply(item, lang);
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
    const brands = brandsOf(item);
    if (!sellable(item) && brands.length === 1 && options.length === brands.length) {
      session.queue.shift();
      if (!inStock(brands[0])) return outOfStock(brands[0], lang);
      session.openParentId = brands[0].id;
      const question = variantQuestion(brands[0], lang);
      const english = variantQuestion(brands[0], "en");
      const heard = last ? `${addedLine(lang)} ${question}` : question;
      const heardEn = last ? `${addedLine("en")} ${english}` : english;
      return {
        say: heard,
        en: heardEn,
        location: last?.item || guideLocation(brands[0]),
        added: last?.added || null,
      };
    }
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
        location: last?.item || guideLocation(item),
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
    if (needsDoor(session)) {
      session.pending = { stage: "entrance", item, resume: "place" };
      const ask = entranceQuestion(lang);
      if (!last) return ask;
      return {
        ...ask,
        say: `${addedLine(lang)} ${ask.say}`,
        en: `${addedLine("en")} ${ask.en}`,
        added: last.added,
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

export function upiLink(amount, vpa = "", payee = "") {
  const id = String(vpa || "").trim();
  const rupees = Math.round(Number(amount) * 100) / 100;
  if (!id || !(rupees > 0)) return "";
  const am = rupees.toFixed(2);
  const base = `upi://pay?pa=${id}&am=${am}&cu=INR`;
  const name = String(payee || "").trim();
  if (!name) return base;
  const withName = `upi://pay?pa=${id}&pn=${encodeURIComponent(name)}&am=${am}&cu=INR`;
  return withName.length <= 80 ? withName : base;
}

function stalled(stage, result) {
  if (stage === "qty") return /How much do you need\?$/.test(result.en);
  if (stage === "bill") return /Add it to the bill\?$/.test(result.en);
  if (stage === "variant") return /Which one\?/.test(result.en);
  return /Say the item again/.test(result.en);
}

export function scoreResult(result, stage) {
  let score = 0;
  if (result.added) score += 60;
  if (result.location && result.location.stock !== 0) score += 35;
  if (result.location && result.location.stock === 0) score += 25;
  if (/In this store we have|In .+ we have/i.test(result.en)) score += 30;
  if (/rupees per|rupees\./i.test(result.en) && /How much|Add it/i.test(result.en) === false) score += 20;
  if (/Yes\.|is out of stock/i.test(result.en)) score += 20;
  if (/not present in the shop|don't have|not in this store/i.test(result.en)) score += 24;
  if (/Add it to the bill/i.test(result.en)) score += 18;
  if (/How much do you need/i.test(result.en) && result.location) score += 22;
  if (stalled(stage, result)) score -= 25;
  if (/Say the item again/i.test(result.en)) score -= 40;
  return score;
}

export function catalogCanAnswer(result, score) {
  if (!result) return false;
  const line = result.en || "";
  if (/Say the item again|didn't catch|Give me an item name/i.test(line)) return false;
  if (result.askEntrance || result.location || result.added || result.shelf?.length) return true;
  if (/How much do you need|Add it to the bill|out of stock|not present in the shop|In this store we have|Added to the bill|Only .+ is left/i.test(line)) return true;
  return score >= 20;
}

export function needsAssist(score, result, text) {
  if (/not present in the shop|Give me an item name|Say the item again|didn't catch|don't have|not in this store/i.test(result.en || "")) return true;
  if (score < 20) return true;
  if (String(text || "").trim().split(/\s+/).length >= 5 && score < 40) return true;
  return false;
}
