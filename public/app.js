import { createSession, resolveUtterance, billTotal, upiLink, normalizeUtterance } from "./resolve.js";
import { qrSvg } from "./qr.js";

const session = createSession();
const heard = document.querySelector("#heard");
const interim = document.querySelector("#interim");
const reply = document.querySelector("#reply");
const replyLang = document.querySelector("#reply-lang");
const replyEn = document.querySelector("#reply-en");
const replyEnLabel = document.querySelector("#reply-en-label");
const step = document.querySelector("#step");
const langPill = document.querySelector("#lang");
const placeName = document.querySelector("#place-name");
const placeEn = document.querySelector("#place-en");
const bill = document.querySelector("#bill");
const empty = document.querySelector("#empty");
const total = document.querySelector("#total");
const pay = document.querySelector("#pay");
const qr = document.querySelector("#qr");
const cloud = document.querySelector("#cloud");
const title = document.querySelector("#title");

let recognition = null;
let speaking = false;
let starting = false;
let lastHeard = "";
let lastAsked = "";
let lastAt = 0;
let pending = "";
let queued = "";
let speakTimer = 0;
let speakGeneration = 0;
let ignoreUntil = 0;
const player = new Audio();
const silentClip = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
let armToken = 0;
let listenCycles = 0;

function rupees(value) {
  return `₹${value}`;
}

const languageName = { ta: "Tamil", hi: "Hindi", en: "English" };

function renderBill() {
  empty.classList.toggle("hidden", session.bill.length > 0);
  while (bill.children.length > session.bill.length) {
    bill.lastElementChild.remove();
  }
  let added = false;
  for (let i = 0; i < session.bill.length; i += 1) {
    const line = session.bill[i];
    let row = bill.children[i];
    const isNew = !row;
    if (!row) {
      row = document.createElement("li");
      row.className = "bill-line";
      row.append(document.createElement("span"), document.createElement("span"));
      row.children[0].className = "bill-name";
      row.children[1].className = "bill-price";
      bill.append(row);
    }
    let label = `${line.name} · ${line.amount} ${line.unit}`;
    if (line.byWeight) label += " · per kg until weighed";
    row.children[0].textContent = label;
    row.children[1].textContent = rupees(line.total);
    if (isNew) {
      added = true;
      row.classList.remove("bill-in");
      void row.offsetWidth;
      row.classList.add("bill-in");
    }
  }
  const amount = billTotal(session);
  const nextTotal = rupees(amount);
  if (total.textContent !== nextTotal) {
    total.textContent = nextTotal;
    if (added || amount > 0) {
      total.classList.remove("total-pop");
      void total.offsetWidth;
      total.classList.add("total-pop");
    }
  }
  const link = upiLink(amount);
  if (!link) {
    pay.classList.add("hidden");
    qr.replaceChildren();
    return;
  }
  pay.classList.remove("hidden");
  qr.innerHTML = qrSvg(link);
}

function markAisle(item) {
  const aisle = item && item.stock !== 0 ? String(item.aisle) : "";
  for (const el of document.querySelectorAll(".aisle")) {
    el.classList.toggle("on", el.dataset.aisle === aisle);
  }
  const marker = document.querySelector("#marker");
  if (!marker) return;
  const target = aisle ? document.querySelector(`.aisle[data-aisle="${aisle}"]`) : null;
  if (!target) {
    marker.classList.add("hidden");
    return;
  }
  const [x, y] = String(target.dataset.mark || "180,220").split(",");
  marker.setAttribute("transform", `translate(${x}, ${y})`);
  marker.classList.remove("hidden");
}

function showPlace(result) {
  if (!result.location) return;
  const item = result.location;
  placeName.textContent = `${item.name}`;
  placeEn.textContent = item.stock === 0
    ? "Out of stock"
    : `${item.section} · aisle ${item.aisle} · ${item.side} side · ${item.position} · ${item.stock} in stock`;
  markAisle(item.stock === 0 ? null : item);
}

function showTurn(text, result) {
  heard.textContent = text;
  interim.textContent = "";
  const regional = session.language === "ta" || session.language === "hi";
  replyLang.textContent = languageName[session.language] || "English";
  reply.textContent = regional ? result.say : (result.en || result.say);
  replyEn.textContent = result.en;
  replyEnLabel.classList.toggle("hidden", !regional || !result.en || result.en === result.say);
  replyEn.classList.toggle("hidden", !regional || !result.en || result.en === result.say);
  langPill.textContent = languageName[session.language] || "English";
  if (session.pending?.stage === "qty") {
    step.textContent = "Asking the quantity";
  } else if (session.pending?.stage === "bill") {
    step.textContent = "Asking whether to add it to the bill";
  } else if (session.openParentId) {
    step.textContent = "Asking which variant";
  } else if (result.location?.stock === 0) {
    step.textContent = "Out of stock";
  } else if (result.added) {
    step.textContent = "Added it to the bill";
  } else if (result.location) {
    step.textContent = "Found the item";
  } else if (/In this store we have|In .+ we have/i.test(result.en)) {
    step.textContent = "Listing what is in the store";
  } else if (/don't have|not in this store/i.test(result.en)) {
    step.textContent = "Item not in the catalog";
  } else if (/Say an item|what is in the store/i.test(result.en)) {
    step.textContent = "Help";
  } else if (/Bill\.|bill is empty/i.test(result.en)) {
    step.textContent = "Reading the bill";
  } else {
    step.textContent = "Listening for the next ask";
  }
}

function pickVoice(lang) {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  const preferred = {
    ta: [/pallavi/i, /tamil/i, /^ta(-|_)/i],
    hi: [/swara/i, /hindi/i, /^hi(-|_)/i],
    en: [/neerja/i, /en-IN/i, /india/i, /^en(-|_)/i],
  }[lang] || [/neerja/i, /^en(-|_)/i];
  for (const match of preferred) {
    const hit = voices.find((voice) => match.test(voice.name) || match.test(voice.lang));
    if (hit) return hit;
  }
  return null;
}

function stopAudio() {
  player.pause();
  player.onended = null;
  player.onerror = null;
}

function armPlayer() {
  const token = ++armToken;
  player.src = silentClip;
  const attempt = player.play();
  if (attempt) {
    attempt.then(() => {
      if (token === armToken) player.pause();
    }).catch(() => {});
  }
}

function finishSpeaking() {
  clearTimeout(speakTimer);
  stopAudio();
  window.speechSynthesis?.cancel();
  speaking = false;
  ignoreUntil = Date.now() + 700;
  const next = queued.trim();
  queued = "";
  listen();
  if (next) handleTranscript(next);
}

function beginSpeaking() {
  speaking = true;
  title.textContent = "Speaking";
  document.body.classList.remove("listening");
  document.body.classList.add("speaking");
  try {
    recognition?.stop();
  } catch {
    /* already stopped */
  }
}

function endTurn(generation) {
  if (speakGeneration !== generation) return;
  speakGeneration += 1;
  finishSpeaking();
}

function playUrl(url) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(watch);
      player.onended = null;
      player.onerror = null;
      resolve(ok);
    };
    armToken += 1;
    player.muted = false;
    player.volume = 1;
    player.onended = () => done(true);
    player.onerror = () => done(false);
    player.src = url;
    const watch = setTimeout(() => done(player.currentTime > 0), 12000);
    player.play().catch(() => done(false));
  });
}

function speakBrowser(text, lang, onDone) {
  const synth = window.speechSynthesis;
  if (!text || !synth) {
    onDone();
    return;
  }
  synth.cancel();
  synth.resume?.();
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoice(lang);
  utterance.lang = voice?.lang || (lang === "hi" ? "hi-IN" : lang === "ta" ? "ta-IN" : "en-IN");
  if (voice) utterance.voice = voice;
  let settled = false;
  const done = () => {
    if (settled) return;
    settled = true;
    clearTimeout(watch);
    onDone();
  };
  const watch = setTimeout(done, Math.min(16000, Math.max(3000, text.length * 90)));
  utterance.onend = done;
  utterance.onerror = done;
  synth.speak(utterance);
}

async function fetchClip(text, lang) {
  const spoken = String(text || "").trim();
  if (!spoken) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch("/api/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: spoken, lang }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return URL.createObjectURL(await response.blob());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function speak(say, en, lang) {
  if (!say && !en) {
    finishSpeaking();
    return;
  }
  armPlayer();
  beginSpeaking();
  const generation = ++speakGeneration;
  speakTimer = setTimeout(() => endTurn(generation), 60000);
  const lines = lang === "en"
    ? [{ text: en || say, lang: "en" }]
    : [{ text: say, lang }].concat(en && en !== say ? [{ text: en, lang: "en" }] : []);
  const run = async () => {
    const clips = await Promise.all(lines.map((line) => fetchClip(line.text, line.lang)));
    if (speakGeneration !== generation) {
      for (const url of clips) if (url) URL.revokeObjectURL(url);
      return;
    }
    for (let i = 0; i < lines.length; i += 1) {
      if (speakGeneration !== generation) break;
      const line = lines[i];
      const url = clips[i];
      let played = false;
      if (url) {
        played = await playUrl(url);
        URL.revokeObjectURL(url);
        clips[i] = null;
      }
      if (!played) {
        await new Promise((resolve) => speakBrowser(line.text, line.lang, resolve));
      }
    }
    for (const url of clips) if (url) URL.revokeObjectURL(url);
    endTurn(generation);
  };
  run();
}

function stageOf() {
  if (session.pending?.stage === "qty") return "qty";
  if (session.pending?.stage === "bill") return "bill";
  if (session.openParentId) return "variant";
  return "find";
}

function snapshotSession() {
  return {
    language: session.language,
    openParentId: session.openParentId,
    queue: session.queue.slice(),
    bill: session.bill.slice(),
    pending: session.pending ? { ...session.pending } : null,
  };
}

function restoreSession(saved) {
  session.language = saved.language;
  session.openParentId = saved.openParentId;
  session.queue = saved.queue;
  session.bill = saved.bill;
  session.pending = saved.pending;
}

function stalled(stage, result) {
  if (stage === "qty") return /How much do you need\?$/.test(result.en);
  if (stage === "bill") return /Add it to the bill\?$/.test(result.en);
  if (stage === "variant") return /Which one\?/.test(result.en);
  return /Say the item again/.test(result.en);
}

function scoreResult(result, stage) {
  let score = 0;
  if (result.added) score += 60;
  if (result.location && result.location.stock !== 0) score += 35;
  if (result.location && result.location.stock === 0) score += 25;
  if (/In this store we have|In .+ we have/i.test(result.en)) score += 30;
  if (/rupees per|rupees\./i.test(result.en) && /How much|Add it/i.test(result.en) === false) score += 20;
  if (/Yes\.|is out of stock/i.test(result.en)) score += 20;
  if (/don't have|not in this store/i.test(result.en)) score += 8;
  if (/Add it to the bill/i.test(result.en)) score += 18;
  if (/How much do you need/i.test(result.en) && result.location) score += 22;
  if (stalled(stage, result)) score -= 25;
  if (/Say the item again/i.test(result.en)) score -= 40;
  return score;
}

function pickInterpretation(candidates, stage) {
  const unique = [];
  for (const candidate of candidates) {
    const value = String(candidate || "").trim();
    if (!value || unique.includes(value)) continue;
    unique.push(value);
  }
  let best = { score: -999, heard: unique[0] || "", interpreted: normalizeUtterance(unique[0] || "", stage) };
  for (const candidate of unique) {
    for (const interpreted of [normalizeUtterance(candidate, stage), candidate]) {
      const saved = snapshotSession();
      const result = resolveUtterance(interpreted, session);
      const score = scoreResult(result, stage);
      restoreSession(saved);
      if (score > best.score) best = { score, heard: candidate, interpreted };
    }
  }
  return best;
}

function handleTranscript(transcript, alternatives = []) {
  const text = String(transcript || "").trim();
  if (!text) return;
  if (Date.now() < ignoreUntil) return;
  if (speaking) {
    queued = text;
    interim.textContent = text;
    return;
  }
  const now = Date.now();
  if (text === lastHeard && now - lastAt < 900) return;
  lastHeard = text;
  lastAt = now;
  pending = "";
  armPlayer();
  const stage = stageOf();
  const picked = pickInterpretation([text, ...alternatives], stage);
  const result = resolveUtterance(picked.interpreted || text, session);
  lastAsked = result.en || "";
  showTurn(picked.heard || text, result);
  showPlace(result);
  renderBill();
  speak(result.say, result.en, session.language);
}

function listen() {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) {
    title.textContent = "Voice unavailable";
    heard.textContent = "This browser has no speech recognition.";
    return;
  }
  if (speaking) return;
  if (!recognition || listenCycles > 40) {
    try {
      recognition?.abort?.();
    } catch {
      /* ignore */
    }
    recognition = new Speech();
    listenCycles = 0;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-IN";
    recognition.maxAlternatives = 5;
    recognition.onresult = (event) => {
      let live = "";
      let finalText = "";
      const alternatives = [];
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i];
        if (piece.isFinal) {
          finalText += `${piece[0].transcript} `;
          for (let a = 0; a < piece.length; a += 1) {
            alternatives.push(piece[a].transcript);
          }
        } else {
          live += piece[0].transcript;
        }
      }
      if (live) {
        pending = live;
        interim.textContent = live;
      }
      if (finalText.trim()) {
        pending = "";
        handleTranscript(finalText, alternatives);
      }
    };
    recognition.onend = () => {
      starting = false;
      listenCycles += 1;
      const leftover = pending.trim();
      pending = "";
      if (leftover && !speaking && Date.now() >= ignoreUntil) handleTranscript(leftover);
      if (!speaking) setTimeout(listen, 280);
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed") {
        title.textContent = "Microphone blocked";
        heard.textContent = "Allow the microphone. Listening starts again after that.";
        return;
      }
      if (event.error === "no-speech") {
        step.textContent = "Didn't catch that. Still listening.";
      }
      if (event.error === "network" || event.error === "aborted") {
        recognition = null;
      }
    };
  }
  title.textContent = "Listening";
  document.body.classList.add("listening");
  document.body.classList.remove("speaking");
  recognition.lang = session.language === "hi" ? "hi-IN" : "en-IN";
  starting = false;
  try {
    recognition.start();
    starting = true;
  } catch {
    /* already listening */
  }
}

async function loadStatus() {
  try {
    const response = await fetch("/api/status");
    const status = await response.json();
    cloud.textContent = status.grok ? "Grok ready" : "Grok: key not set";
  } catch {
    cloud.textContent = "Grok: key not set";
  }
}

loadStatus();
window.speechSynthesis?.getVoices?.();
window.speechSynthesis?.addEventListener?.("voiceschanged", () => window.speechSynthesis.getVoices());
listen();
