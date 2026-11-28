import { createSession, resolveUtterance, billTotal, hear } from "./resolve.js";

const session = createSession();
const heard = document.querySelector("#heard");
const interim = document.querySelector("#interim");
const reply = document.querySelector("#reply");
const replyLang = document.querySelector("#reply-lang");
const replyEn = document.querySelector("#reply-en");
const step = document.querySelector("#step");
const langPill = document.querySelector("#lang");
const placeName = document.querySelector("#place-name");
const placeEn = document.querySelector("#place-en");
const bill = document.querySelector("#bill");
const empty = document.querySelector("#empty");
const total = document.querySelector("#total");
const cloud = document.querySelector("#cloud");
const log = document.querySelector("#log");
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
let grokReady = false;
const player = new Audio();
const silentClip = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
let armToken = 0;

function rupees(value) {
  return `₹${value}`;
}

const languageName = { ta: "Tamil", hi: "Hindi", en: "English" };

function renderBill() {
  bill.replaceChildren();
  empty.classList.toggle("hidden", session.bill.length > 0);
  for (const line of session.bill) {
    const row = document.createElement("li");
    const name = document.createElement("span");
    const price = document.createElement("span");
    name.textContent = `${line.name} · ${line.amount} ${line.unit}`;
    price.textContent = rupees(line.total);
    if (line.byWeight) name.textContent += " · per kg until weighed";
    row.append(name, price);
    bill.append(row);
  }
  total.textContent = rupees(billTotal(session));
}

function addLog(text) {
  const row = document.createElement("li");
  row.textContent = text;
  log.prepend(row);
  while (log.children.length > 8) log.lastChild.remove();
}

function showPlace(result) {
  if (!result.location) return;
  const item = result.location;
  placeName.textContent = `${item.name}`;
  placeEn.textContent = item.stock === 0
    ? "Out of stock"
    : `${item.section} · aisle ${item.aisle} · ${item.side} side · ${item.position} · ${item.stock} in stock`;
}

function showTurn(text, result) {
  heard.textContent = text;
  interim.textContent = "";
  replyLang.textContent = languageName[session.language] || "Tamil";
  reply.textContent = result.say;
  replyEn.textContent = result.en;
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
  } else {
    step.textContent = "Did not match an item";
  }
  addLog(`Heard “${text}” → ${result.say} / ${result.en}`);
}

function pickVoice(lang) {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  const wanted = lang === "hi" ? "hi" : lang === "ta" ? "ta" : "en";
  return voices.find((voice) => voice.lang.toLowerCase().startsWith(wanted)) || null;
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
      player.onended = null;
      player.onerror = null;
      resolve(ok);
    };
    armToken += 1;
    player.onended = () => done(true);
    player.onerror = () => done(false);
    player.src = url;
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
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = pickVoice(lang);
  utterance.lang = voice?.lang || (lang === "hi" ? "hi-IN" : lang === "ta" ? "ta-IN" : "en-IN");
  if (voice) utterance.voice = voice;
  utterance.onend = onDone;
  utterance.onerror = onDone;
  synth.speak(utterance);
}

async function fetchClip(text, lang) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch("/api/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang }),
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
  beginSpeaking();
  const generation = ++speakGeneration;
  speakTimer = setTimeout(() => endTurn(generation), 40000);
  const lines = [{ text: say, lang }];
  if (en && en !== say) lines.push({ text: en, lang: "en" });
  const run = async () => {
    for (const line of lines) {
      if (speakGeneration !== generation || !line.text) continue;
      const url = await fetchClip(line.text, line.lang);
      if (speakGeneration !== generation) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      const played = url ? await playUrl(url) : false;
      if (url) URL.revokeObjectURL(url);
      if (!played) await new Promise((resolve) => speakBrowser(line.text, line.lang, resolve));
    }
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

async function interpret(text, stage) {
  if (!grokReady) return text;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 22000);
  try {
    const response = await fetch("/api/understand", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: hear(text),
        stage,
        language: session.language === "hi" ? "hi" : "",
        asked: lastAsked,
      }),
      signal: controller.signal,
    });
    if (!response.ok) return text;
    const body = await response.json();
    return String(body.text || "").trim() || text;
  } catch {
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function handleTranscript(transcript) {
  const text = transcript.trim();
  if (!text) return;
  if (Date.now() < ignoreUntil) return;
  if (speaking) {
    queued = text;
    interim.textContent = text;
    return;
  }
  const now = Date.now();
  if (text === lastHeard && now - lastAt < 700) return;
  lastHeard = text;
  lastAt = now;
  pending = "";
  armPlayer();
  if (grokReady) step.textContent = "Understanding";
  const stage = stageOf();
  let interpreted = await interpret(text, stage);
  const saved = snapshotSession();
  let result = resolveUtterance(interpreted, session);
  if (interpreted !== text && stalled(stage, result)) {
    restoreSession(saved);
    result = resolveUtterance(text, session);
  }
  lastAsked = result.en || "";
  showTurn(text, result);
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
  if (!recognition) {
    recognition = new Speech();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-IN";
    recognition.onresult = (event) => {
      let live = "";
      let finalText = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i];
        if (piece.isFinal) finalText += `${piece[0].transcript} `;
        else live += piece[0].transcript;
      }
      if (live) {
        pending = live;
        interim.textContent = live;
      }
      if (finalText.trim()) {
        pending = "";
        handleTranscript(finalText);
      }
    };
    recognition.onend = () => {
      starting = false;
      const leftover = pending.trim();
      pending = "";
      if (leftover && !speaking && Date.now() >= ignoreUntil) handleTranscript(leftover);
      if (!speaking) setTimeout(listen, 250);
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
    grokReady = Boolean(status.grok);
    cloud.textContent = status.grok ? "Grok ready" : "Grok: key not set";
  } catch {
    grokReady = false;
    cloud.textContent = "Grok: key not set";
  }
}

loadStatus();
window.speechSynthesis?.getVoices?.();
window.speechSynthesis?.addEventListener?.("voiceschanged", () => window.speechSynthesis.getVoices());
listen();
