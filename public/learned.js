import { catalog } from "./catalog.js";
import { useLearnedGroceries } from "./groceries.js";

const empty = () => ({ groceries: [], notItems: [], phrases: {} });

let book = empty();

function fold(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function protectedWords(extra = []) {
  const words = new Set(extra.map((word) => fold(word)).filter(Boolean));
  for (const item of catalog) {
    words.add(fold(item.id));
    words.add(fold(item.name));
    for (const alias of item.aliases || []) words.add(fold(alias));
  }
  return words;
}

export function parseAssist(line) {
  const parts = String(line || "").split("||").map((part) => part.trim());
  const language = (parts[1] || "").toLowerCase();
  const tone = (parts[2] || "").toLowerCase();
  const knownLang = ["en", "ta", "hi", "ml", "te", "kn"].includes(language);
  const knownTone = ["plain", "polite", "brief", "urgent", "frustrated"].includes(tone);
  if (parts[0] && knownLang && knownTone) return { command: parts[0], language, tone };
  return { command: String(line || "").trim(), language: "", tone: "" };
}

export function learnedSnapshot() {
  return {
    groceries: [...book.groceries],
    notItems: [...book.notItems],
    phrases: { ...book.phrases },
  };
}

export function applyLearned(next) {
  const data = next && typeof next === "object" ? next : empty();
  book = {
    groceries: Array.isArray(data.groceries) ? data.groceries.map(fold).filter(Boolean) : [],
    notItems: Array.isArray(data.notItems) ? data.notItems.map(fold).filter(Boolean) : [],
    phrases: data.phrases && typeof data.phrases === "object" ? { ...data.phrases } : {},
  };
  useLearnedGroceries(book.groceries);
  return learnedSnapshot();
}

export function learnedPhrase(text) {
  const key = fold(text);
  return key ? book.phrases[key] || "" : "";
}

export function learnedBlocks(text) {
  const words = fold(text).split(" ").filter((word) => word.length >= 3);
  if (!words.length) return false;
  return words.every((word) => book.notItems.includes(word));
}

export function noteLearned(heard, command, guarded = []) {
  const spoken = fold(heard);
  const line = String(command || "").trim().toLowerCase();
  if (!spoken || !line || spoken.length > 120 || line.length > 80) return learnedSnapshot();
  const kept = protectedWords(guarded);
  const missing = line.match(/^missing:\s+(.+)$/);
  if (missing) {
    const name = fold(missing[1]);
    if (name.length >= 3 && !kept.has(name) && !book.groceries.includes(name)) book.groceries.push(name);
    book.phrases[spoken] = `missing: ${name}`;
  } else if (line === "not an item") {
    const words = spoken.split(" ").filter((word) => word.length >= 4 && !kept.has(word));
    for (const word of words) {
      if (!book.notItems.includes(word)) book.notItems.push(word);
    }
    if (words.length) book.phrases[spoken] = "not an item";
  } else if (/^(yes|no)$/.test(line) || /^\d/.test(line)) {
    return learnedSnapshot();
  } else {
    book.phrases[spoken] = fold(line) || line;
  }
  book.groceries = book.groceries.slice(-300);
  book.notItems = book.notItems.slice(-300);
  const keys = Object.keys(book.phrases);
  if (keys.length > 400) {
    for (const key of keys.slice(0, keys.length - 400)) delete book.phrases[key];
  }
  useLearnedGroceries(book.groceries);
  return learnedSnapshot();
}
