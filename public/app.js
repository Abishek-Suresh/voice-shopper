import { createSession, resolveUtterance, billTotal, upiLink, normalizeUtterance, languageOf, shouldAdoptEnglish, hearTone, scoreResult, shortageReply, noteIfFinished, unrecordedReply, categoryAsk } from "./resolve.js";
import { applyLearned, learnedPhrase, learnedSnapshot, noteLearned, parseAssist } from "./learned.js";
import { catalog, replaceCatalog, setStock } from "./catalog.js";
import { qrSvg } from "./qr.js";
import { MAP_H, MAP_W, entrancePoint, renderFloor, routePath, routeTo } from "./route.js";
import { STEP_PX, createStepCounter, pathLength, poseAt } from "./walk.js";
import autoAnimate from "./vendor/auto-animate.js";

const SESSION_KEY = "voice-shopper-session";
const LEARNED_KEY = "voice-shopper-learned";

function loadSession() {
  const session = createSession();
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    if (!saved || typeof saved !== "object") return session;
    if (saved.language) session.language = saved.language;
    session.openParentId = saved.openParentId || null;
    session.queue = Array.isArray(saved.queue) ? saved.queue : [];
    session.bill = Array.isArray(saved.bill) ? saved.bill : [];
    session.pending = saved.pending || null;
    const stand = saved.stand;
    const onThisFloor = saved.map === "doors";
    session.stand = onThisFloor && stand && Number.isFinite(stand.x) && Number.isFinite(stand.y)
      ? { x: stand.x, y: stand.y }
      : null;
    session.guidedId = saved.guidedId || null;
    session.entrance = onThisFloor && (saved.entrance === "left" || saved.entrance === "right") ? saved.entrance : null;
  } catch {
    /* a bad saved trip starts empty */
  }
  return session;
}

function saveSession() {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
      language: session.language,
      openParentId: session.openParentId,
      queue: session.queue,
      bill: session.bill,
      pending: session.pending,
      map: "doors",
      stand: session.stand,
      guidedId: session.guidedId,
      entrance: session.entrance,
    }));
  } catch {
    /* private mode can refuse storage; the live trip still works */
  }
}

const session = loadSession();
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
const shelfBoard = document.querySelector("#shelf-board");
const shelfList = document.querySelector("#shelf-list");
const shelfNote = document.querySelector("#shelf-note");
const bill = document.querySelector("#bill");
const empty = document.querySelector("#empty");
const total = document.querySelector("#total");
const pay = document.querySelector("#pay");
const payNote = document.querySelector("#pay-note");
const qr = document.querySelector("#qr");
const upiId = document.querySelector("#upi-id");
const cloud = document.querySelector("#cloud");
const title = document.querySelector("#title");
const earBoard = document.querySelector("#ear");
const motion = { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" };
autoAnimate(bill, motion);
autoAnimate(shelfList, motion);

let razorpayReady = false;
let razorpayLive = false;
let shopPay = { upiId: "", payee: "" };
let paying = false;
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
let asrLangCode = "en-IN";
let earLang = "auto"; // auto | ta | hi | ml | en — forces ASR / Wispr language
let wisprReady = false;
let wisprLooping = false;
let grokReady = false;
let handlingTurn = false;
let micStream = null;
let inputPrimed = false;
let priming = null;
let deviceTimer = 0;
let captureMisses = 0;
const player = new Audio();
const silentClip = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
let armToken = 0;
let listenCycles = 0;
const languageName = { ta: "Tamil", hi: "Hindi", ml: "Malayalam", te: "Telugu", kn: "Kannada", en: "English" };

function asrLang() {
  // Auto must stay on one recognizer. Pinning ta-IN after the first Tamil
  // sentence makes the next Hindi sentence come back as Tamil.
  if (earLang === "hi") return "hi-IN";
  if (earLang === "ml") return "ml-IN";
  if (earLang === "te") return "te-IN";
  if (earLang === "kn") return "kn-IN";
  if (earLang === "ta") return "ta-IN";
  if (earLang === "en") return "en-IN";
  return "en-IN";
}

function wisprLangHint() {
  if (earLang !== "auto") return earLang;
  return "auto";
}

function setEar(next) {
  earLang = next;
  for (const btn of earBoard?.querySelectorAll(".ear-btn") || []) {
    btn.classList.toggle("active", btn.dataset.ear === next);
  }
  if (next === "ta" || next === "hi" || next === "ml" || next === "te" || next === "kn" || next === "en") {
    session.language = next;
    langPill.textContent = languageName[next] || "English";
    saveSession();
  }
  // Recreate Chrome ASR on the matching locale; Tamil needs ta-IN / Wispr ["ta"].
  try {
    recognition?.abort?.();
  } catch {
    /* ignore */
  }
  recognition = null;
  asrLangCode = "";
  if (!speaking) listen();
}

earBoard?.addEventListener("click", (event) => {
  const btn = event.target.closest(".ear-btn");
  if (!btn?.dataset?.ear) return;
  setEar(btn.dataset.ear);
});

/** Extra ASR guesses — en-IN often writes Tamil paal as Paul / pool / pearl. */
function asrRepairCandidates(text) {
  const base = String(text || "").trim();
  if (!base) return [];
  const out = [base];
  const lower = base.toLowerCase();
  const milkFixed = lower
    .replace(/\b(paul|pool|pearl|parle|pall|pol|fall|pull)\b/g, "paal")
    .replace(/\b(paal|pal|milk)\s*packets?\b/g, "paal packet")
    .replace(/\bpackets?\s*(of\s*)?(paal|pal|milk)\b/g, "paal packet");
  if (milkFixed !== lower) out.push(milkFixed);
  if (/\bpacket\b/.test(lower) && !/\b(paal|pal|milk|doodh|dudh)\b/.test(milkFixed)) {
    out.push(milkFixed.replace(/\bpackets?\b/, "paal packet"));
  }
  if (/\b(vaanganum|vanganum|wanganum|wantanum|venum)\b/.test(lower) && !/\b(paal|pal|milk|onion|vengayam)\b/.test(milkFixed)) {
    // Tamil "… vaanganum" with a mangled item — try milk when packet is present.
    if (/\bpacket\b/.test(lower)) out.push("paal");
  }
  return out;
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") resolve(reader.result.split(",")[1] || "");
      else reject(new Error("base64 failed"));
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function webmToWav16k(webmBlob) {
  const audioContext = new AudioContext();
  try {
    const arrayBuffer = await webmBlob.arrayBuffer();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    const targetSampleRate = 16000;
    const newLength = Math.max(1, Math.floor(audioBuffer.length * (targetSampleRate / audioBuffer.sampleRate)));
    const offline = new OfflineAudioContext(1, newLength, targetSampleRate);
    const source = offline.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    const samples = rendered.getChannelData(0);
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const writeString = (offset, string) => {
      for (let i = 0; i < string.length; i += 1) view.setUint8(offset + i, string.charCodeAt(i));
    };
    writeString(0, "RIFF");
    view.setUint32(4, 36 + samples.length * 2, true);
    writeString(8, "WAVE");
    writeString(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, targetSampleRate, true);
    view.setUint32(28, targetSampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, "data");
    view.setUint32(40, samples.length * 2, true);
    let offset = 44;
    for (let i = 0; i < samples.length; i += 1) {
      const sample = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
    return new Blob([view], { type: "audio/wav" });
  } finally {
    await audioContext.close().catch(() => {});
  }
}

function releaseMic() {
  if (!micStream) return;
  for (const track of micStream.getTracks()) track.stop();
  micStream = null;
}

function headsetInput(devices) {
  return devices.find((device) => (
    device.kind === "audioinput"
    && /airpod|bluetooth|headset|headphone|buds|beats|bose|jabra/i.test(device.label)
  ));
}

async function primeInput() {
  const devicesApi = navigator.mediaDevices;
  if (!devicesApi?.getUserMedia) return;
  // Chrome's recognizer hears nothing on a Bluetooth headset while another stream holds that mic.
  releaseMic();
  const audio = { echoCancellation: true, noiseSuppression: true, channelCount: 1 };
  try {
    let list = await devicesApi.enumerateDevices();
    let headset = headsetInput(list);
    if (!headset) {
      const probe = await devicesApi.getUserMedia({ audio });
      for (const track of probe.getTracks()) track.stop();
      list = await devicesApi.enumerateDevices();
      headset = headsetInput(list);
    }
    if (!headset?.deviceId) return;
    const stream = await devicesApi.getUserMedia({
      audio: { ...audio, deviceId: { exact: headset.deviceId } },
    });
    for (const track of stream.getTracks()) track.stop();
  } catch {
    /* the recognizer asks for the default mic itself */
  }
}

async function ensureMic() {
  if (micStream) return micStream;
  micStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      channelCount: 1,
    },
  });
  return micStream;
}

async function recordWisprChunk(ms = 2400) {
  const stream = await ensureMic();
  const chunks = [];
  const recorder = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm" });
  const done = new Promise((resolve) => {
    recorder.ondataavailable = (event) => {
      if (event.data?.size) chunks.push(event.data);
    };
    recorder.onstop = () => resolve();
  });
  recorder.start();
  await new Promise((resolve) => setTimeout(resolve, ms));
  if (recorder.state !== "inactive") recorder.stop();
  await done;
  if (!chunks.length) return null;
  return new Blob(chunks, { type: "audio/webm" });
}

async function transcribeWisprBlob(webmBlob) {
  const wav = await webmToWav16k(webmBlob);
  const audio = await blobToBase64(wav);
  if (!audio) return null;
  const response = await fetch("/api/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audio, language: wisprLangHint() }),
  });
  if (!response.ok) return null;
  const payload = await response.json();
  return String(payload.text || "").trim();
}

async function runWisprLoop() {
  if (!wisprReady || wisprLooping) return;
  wisprLooping = true;
  while (wisprReady) {
    if (speaking || document.hidden) {
      await new Promise((resolve) => setTimeout(resolve, 400));
      continue;
    }
    try {
      const webm = await recordWisprChunk(earLang === "ta" || earLang === "ml" || earLang === "te" || earLang === "kn" ? 2800 : 2400);
      if (!webm || speaking) continue;
      const text = await transcribeWisprBlob(webm);
      if (text) handleTranscript(text, [text]);
    } catch (error) {
      console.warn("wispr ear", error);
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
  }
  wisprLooping = false;
}

function rupees(value) {
  const rounded = Math.round(Number(value) * 100) / 100;
  if (!Number.isFinite(rounded)) return "₹0";
  return Number.isInteger(rounded) ? `₹${rounded}` : `₹${rounded.toFixed(2)}`;
}

function loadCheckout() {
  if (globalThis.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Razorpay checkout did not load"));
    document.head.append(script);
  });
}

function paidLine(lang) {
  const en = "Payment received. The bill is paid.";
  const say = {
    ta: "பணம் வந்துடுச்சு. பில் முடிஞ்சிருச்சு.",
    hi: "भुगतान हो गया. बिल भर दिया.",
    ml: "പണം കിട്ടി. ബിൽ അടച്ചു.",
    te: "చెల్లింపు అయింది. బిల్లు అయిపోయింది.",
    kn: "ಪಾವತಿ ಆಯಿತು. ಬಿಲ್ ಆಯಿತು.",
  }[lang] || en;
  return { say, en };
}

function settlePaidBill() {
  session.bill = [];
  session.pending = null;
  session.openParentId = null;
  session.queue = [];
  saveSession();
  renderBill();
  const line = paidLine(session.language);
  showTurn("Paid", line);
  speak(line.say, line.en, session.language);
}

async function startPayment() {
  if (paying || !session.bill.length) return;
  if (!razorpayReady) {
    payNote.textContent = "Razorpay keys are not on this shop yet.";
    return;
  }
  paying = true;
  renderBill();
  try {
    const response = await fetch("/api/pay/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lines: session.bill.map((line) => ({ id: line.id, amount: line.amount })),
      }),
    });
    const order = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(order.error || "Razorpay did not open the payment");
    await loadCheckout();
    const checkout = new globalThis.Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency || "INR",
      name: "Voice Shopper",
      description: "Grocery bill",
      order_id: order.orderId,
      theme: { color: "#1f7a4d" },
      handler: async (payment) => {
        try {
          const verified = await fetch("/api/pay/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              orderId: payment.razorpay_order_id,
              paymentId: payment.razorpay_payment_id,
              signature: payment.razorpay_signature,
              lines: session.bill.map((line) => ({ id: line.id, amount: line.amount })),
            }),
          });
          if (!verified.ok) throw new Error("payment was not verified");
          for (const line of session.bill) line.paid = true;
          paying = false;
          settlePaidBill();
        } catch (error) {
          console.warn("razorpay", error);
          paying = false;
          renderBill();
          payNote.textContent = "Razorpay did not confirm this bill. It is still open.";
        }
      },
      modal: {
        ondismiss: () => {
          paying = false;
          renderBill();
          payNote.textContent = "Payment was cancelled. The bill is still open.";
        },
      },
    });
    checkout.on("payment.failed", () => {
      paying = false;
      renderBill();
      payNote.textContent = "Razorpay did not take the payment. The bill is still open.";
    });
    checkout.open();
  } catch (error) {
    console.warn("razorpay", error);
    paying = false;
    renderBill();
    payNote.textContent = error.message || "Razorpay did not open the payment.";
  }
}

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
    const label = `${line.name} · ${line.amount} ${line.unit}`;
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
  if (!amount) {
    pay.classList.add("hidden");
    return;
  }
  pay.classList.remove("hidden");
  const link = upiLink(amount, shopPay.upiId, shopPay.payee || "Voice shopper");
  if (link) {
    try {
      qr.innerHTML = qrSvg(link);
      qr.hidden = false;
    } catch {
      qr.replaceChildren();
      qr.hidden = true;
    }
    upiId.hidden = false;
    upiId.textContent = shopPay.upiId;
  } else {
    qr.replaceChildren();
    qr.hidden = true;
    upiId.hidden = true;
    upiId.textContent = "";
  }
  if (paying) payNote.textContent = "Opening Razorpay…";
  else if (razorpayReady && razorpayLive) payNote.textContent = "Say pay. Razorpay opens, and the bill closes after it confirms the payment.";
  else if (razorpayReady) payNote.textContent = "Say pay. Razorpay test mode does not charge a real account.";
  else payNote.textContent = "Razorpay keys are not on this shop yet.";
}

let walk = null;
let realSteps = false;
const stepCounter = createStepCounter();

function stopWalk() {
  if (walk?.timer) clearInterval(walk.timer);
  walk = null;
}

function paintWalk() {
  if (!walk) return;
  const pose = poseAt(walk.points, walk.distance);
  const you = document.querySelector("#you");
  const note = document.querySelector("#plan-note");
  if (!pose || !you) return;
  you.setAttribute("transform", `translate(${pose.x},${pose.y}) rotate(${pose.deg})`);
  you.classList.remove("hidden");
  session.stand = { x: pose.x, y: pose.y };
  if (note) note.textContent = pose.done ? "You are here" : "Walking the aisle";
  if (pose.done && walk.timer) {
    clearInterval(walk.timer);
    walk.timer = null;
  }
}

function advanceWalk() {
  if (!walk) return;
  walk.distance = Math.min(pathLength(walk.points), walk.distance + STEP_PX);
  paintWalk();
}

function layRoute(path) {
  const line = document.querySelector("#route-line");
  const casing = document.querySelector("#route-casing");
  if (!line) return;
  line.setAttribute("d", path);
  casing?.setAttribute("d", path);
  line.style.transition = "none";
  line.style.strokeDasharray = "";
  line.style.strokeDashoffset = "";
  line.style.animation = "";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const length = line.getTotalLength();
  if (!length) return;
  line.style.animation = "none";
  line.style.strokeDasharray = `${length}`;
  line.style.strokeDashoffset = `${length}`;
  requestAnimationFrame(() => {
    line.style.transition = "stroke-dashoffset 0.9s cubic-bezier(0.22, 1, 0.36, 1)";
    line.style.strokeDashoffset = "0";
  });
  const finish = () => {
    line.style.transition = "";
    line.style.strokeDasharray = "";
    line.style.strokeDashoffset = "";
    line.style.animation = "";
  };
  line.addEventListener("transitionend", finish, { once: true });
  setTimeout(finish, 1000);
}

function beginWalk(points) {
  stopWalk();
  if (!points || points.length < 2) return;
  const route = document.querySelector("#route");
  layRoute(routePath(points));
  route?.classList.remove("hidden");
  walk = { points, distance: 0, timer: null };
  paintWalk();
  if (!realSteps) {
    walk.timer = setInterval(() => {
      if (realSteps) {
        clearInterval(walk.timer);
        walk.timer = null;
        return;
      }
      advanceWalk();
    }, 420);
  }
}

function armMotion() {
  if (armMotion.done) return;
  armMotion.done = true;
  window.addEventListener("devicemotion", (event) => {
    const accel = event.accelerationIncludingGravity;
    if (!accel) return;
    const mag = Math.hypot(accel.x || 0, accel.y || 0, accel.z || 0);
    if (!stepCounter.push(mag, event.timeStamp || Date.now())) return;
    realSteps = true;
    if (walk?.timer) {
      clearInterval(walk.timer);
      walk.timer = null;
    }
    advanceWalk();
  });
}

function placeText(item) {
  if (item.guide) {
    const bay = item.bay ? `bay ${item.bay}` : item.position;
    return [item.section, item.aisle, bay].filter(Boolean).join(" · ");
  }
  if (item.zoneId) return item.position ? `${item.name} · ${item.position}` : item.name;
  const bay = item.bay ? `bay ${item.bay}` : item.position;
  return `${item.section} · ${item.aisle} · ${bay} · ${item.stock} in stock.`;
}

function showDoor(side) {
  for (const el of document.querySelectorAll(".entrance-label")) {
    el.classList.toggle("is-on", Boolean(side) && el.dataset.door === side);
  }
}

function doorStand(side) {
  const door = entrancePoint(side);
  return door ? { x: door.x, y: door.y } : null;
}

function markAisle(item, from = null) {
  const trip = item && item.stock !== 0 ? routeTo(item, from) : null;
  for (const el of document.querySelectorAll(".aisle")) {
    const on = el.dataset.aisle === (trip?.sectionId || "");
    el.classList.toggle("on", on);
    el.classList.remove("sheen");
    if (on) requestAnimationFrame(() => el.classList.add("sheen"));
  }
  const marker = document.querySelector("#marker");
  const route = document.querySelector("#route");
  const note = document.querySelector("#plan-note");
  if (!marker || !trip) {
    marker?.classList.add("hidden");
    route?.classList.add("hidden");
    document.querySelector("#you")?.classList.add("hidden");
    stopWalk();
    if (note) note.textContent = "Top-down floor plan";
    return null;
  }
  marker.setAttribute("transform", `translate(${trip.x}, ${trip.y})`);
  marker.classList.remove("hidden");
  beginWalk(trip.points);
  return trip;
}

function hideShelf() {
  if (!shelfBoard || !shelfList) return;
  shelfBoard.classList.add("hidden");
  shelfList.replaceChildren();
}

function showShelf(result) {
  if (!shelfBoard || !shelfList) return;
  const rows = Array.isArray(result?.shelf) ? result.shelf : [];
  if (!rows.length) {
    hideShelf();
    return;
  }
  shelfBoard.classList.remove("hidden");
  if (shelfNote) {
    shelfNote.textContent = session.language === "ta"
      ? "ஒரு பொருள் சொல்லுங்க"
      : session.language === "hi"
        ? "कोई चीज़ बोलो"
        : session.language === "ml"
          ? "ഒരു സാധനം പറയൂ"
          : session.language === "te"
            ? "ఒక సామాను చెప్పండి"
            : session.language === "kn"
              ? "ಒಂದು ಸಾಮಾನು ಹೇಳಿ"
              : "Say any item to find it";
  }
  shelfList.replaceChildren();
  rows.forEach((item, index) => {
    const li = document.createElement("li");
    li.className = `shelf-item${item.stock === 0 ? " is-out" : ""}`;
    li.style.animationDelay = `${0.05 + index * 0.07}s`;
    const name = document.createElement("span");
    name.className = "shelf-item-name";
    name.textContent = item.localName || item.name;
    const meta = document.createElement("span");
    meta.className = "shelf-item-meta";
    meta.textContent = item.stock === 0
      ? `${item.section} · aisle ${item.aisle} · out of stock`
      : `${item.section} · aisle ${item.aisle}`;
    li.append(name, meta);
    shelfList.append(li);
  });
  writeText(placeName, "Store shelf");
  placeEn.textContent = `${rows.length} items available to ask for`;
  session.guidedId = null;
  markAisle(null);
}

function catalogItem(id) {
  return catalog.find((row) => row.id === id) || null;
}

function showGuide(item, from) {
  if (!item || item.stock === 0) {
    session.guidedId = null;
    writeText(placeName, "Waiting for an item");
    placeEn.textContent = "";
    markAisle(null);
    return;
  }
  if (!from && session.entrance) from = doorStand(session.entrance);
  showDoor(session.entrance);
  const trip = markAisle(item, from || session.stand);
  if (!trip) return;
  session.guidedId = item.id;
  writeText(placeName, item.name);
  placeEn.textContent = placeText(item);
}

function showPlace(result) {
  if (result?.here) {
    session.stand = { x: result.here.x, y: result.here.y };
    if (result.here.entrance) {
      session.entrance = result.here.entrance;
      showDoor(session.entrance);
    }
    hideShelf();
    const pending = session.pending?.item;
    const guided = pending
      ? catalogItem(pending.id)
      : catalogItem(session.guidedId);
    if (guided && guided.stock !== 0) showGuide(guided, session.stand);
    else {
      session.guidedId = null;
      markAisle(null);
    }
    return;
  }
  if (result?.fromEntrance) {
    if (result.entrance) session.entrance = result.entrance;
    session.stand = doorStand(session.entrance);
    showDoor(session.entrance);
    hideShelf();
    const pending = session.pending?.item;
    if (pending && pending.stock !== 0) showGuide(catalogItem(pending.id) || pending, session.stand);
    else {
      session.guidedId = null;
      writeText(placeName, "Waiting for an item");
      placeEn.textContent = "";
      markAisle(null);
    }
    return;
  }
  if (result?.shelf?.length) {
    showShelf(result);
    return;
  }
  hideShelf();
  if (!result?.location) {
    const pending = session.pending?.item;
    if (pending && pending.stock !== 0 && session.guidedId && session.guidedId !== pending.id) {
      showGuide(catalogItem(pending.id) || pending, session.stand);
      return;
    }
    if (pending && session.guidedId === pending.id) return;
    if (pending) return;
    session.guidedId = null;
    writeText(placeName, "Waiting for an item");
    placeEn.textContent = "";
    markAisle(null);
    return;
  }
  const item = result.location;
  if (item.stock === 0) {
    writeText(placeName, item.name);
    placeEn.textContent = "Out of stock";
    session.guidedId = null;
    markAisle(null);
    return;
  }
  if (session.entrance) session.stand = doorStand(session.entrance);
  showGuide(item, session.stand);
}

function isRegionalLang(lang) {
  return lang === "ta" || lang === "hi" || lang === "ml" || lang === "te" || lang === "kn";
}

/**
 * Match the shopper's latest utterance language.
 * Regional → bilingual replies. Clear English after regional → English-only first reply.
 */
function lockShopperLanguage(text, alternatives = []) {
  for (const sample of [text, ...alternatives]) {
    const lang = languageOf(sample);
    if (isRegionalLang(lang)) {
      session.language = lang;
      return lang;
    }
  }
  if (shouldAdoptEnglish(text) || alternatives.some((sample) => shouldAdoptEnglish(sample))) {
    session.language = "en";
    return "en";
  }
  return session.language;
}

function writeText(node, value) {
  const next = value ?? "";
  if (!node || node.textContent === next) return;
  node.textContent = next;
  node.classList.remove("settle");
  void node.offsetWidth;
  node.classList.add("settle");
}

function showTurn(text, result) {
  writeText(heard, text);
  interim.textContent = "";
  const regional = isRegionalLang(session.language);
  const regionalLine = result.say || result.en || "";
  const englishLine = result.en || result.say || "";
  replyLang.textContent = languageName[session.language] || "English";
  // Regional ask → regional sentence on top, English always visible underneath.
  writeText(reply, regional ? regionalLine : englishLine);
  writeText(replyEn, englishLine);
  const showEnglish = regional && Boolean(englishLine);
  replyEnLabel.classList.toggle("hidden", !showEnglish);
  replyEn.classList.toggle("hidden", !showEnglish);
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
  } else if (result.shelf?.length) {
    step.textContent = "Listing what is in the store";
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
  } else if (result.settled) {
    step.textContent = "Payment received";
  } else if (/Razorpay|UPI code/i.test(result.en)) {
    step.textContent = result.pay ? "Opening Razorpay" : "Waiting for items before payment";
  } else {
    step.textContent = "Listening for the next ask";
  }
}

// Lock one browser voice per language for the whole page session.
const lockedVoices = { ta: null, hi: null, ml: null, te: null, kn: null, en: null };
// Stick to neural or browser per language so the voice does not flip mid-trip.
const speakPath = { ta: null, hi: null, ml: null, te: null, kn: null, en: null };

function voiceKey(lang) {
  if (lang === "hi") return "hi";
  if (lang === "ta") return "ta";
  if (lang === "ml") return "ml";
  if (lang === "te") return "te";
  if (lang === "kn") return "kn";
  return "en";
}

function voiceNaturalScore(voice) {
  const name = `${voice.name} ${voice.lang}`;
  let score = 0;
  if (/neural|natural|premium|enhanced|online|google/i.test(name)) score += 60;
  if (/siri|Samantha|Karen|Moira|Veena|Lekha|Kyoko/i.test(name)) score += 40;
  if (/compact|eloquence|espeak|robot|microsoft.*desktop/i.test(name)) score -= 100;
  if (voice.localService && /compact|eloquence/i.test(name)) score -= 40;
  return score;
}

function pickVoice(lang) {
  const key = voiceKey(lang);
  const voices = window.speechSynthesis?.getVoices?.() || [];
  if (lockedVoices[key]) {
    const still = voices.find((voice) => voice.voiceURI === lockedVoices[key]);
    if (still) return still;
    lockedVoices[key] = null;
  }
  const preferred = {
    ta: [
      /pallavi/i,
      /google\s*தமிழ்/i,
      /google\s*tamil/i,
      /lekha/i,
      /^ta(-|_)/i,
    ],
    hi: [
      /swara/i,
      /google\s*हिन्दी/i,
      /google\s*hindi/i,
      /lekha/i,
      /^hi(-|_)/i,
    ],
    ml: [
      /sobhana/i,
      /midhun/i,
      /google\s*മലയാളം/i,
      /google\s*malayalam/i,
      /^ml(-|_)/i,
    ],
    te: [
      /shruti/i,
      /mohan/i,
      /google\s*తెలుగు/i,
      /google\s*telugu/i,
      /^te(-|_)/i,
    ],
    kn: [
      /sapna/i,
      /gagan/i,
      /google\s*ಕನ್ನಡ/i,
      /google\s*kannada/i,
      /^kn(-|_)/i,
    ],
    en: [
      /neerja/i,
      /google\s*us\s*english/i,
      /google\s*uk\s*english/i,
      /samantha/i,
      /karen/i,
      /moira/i,
      /heera/i,
      /veena/i,
      /en-IN/i,
      /english \(india\)/i,
    ],
  }[key];
  let hit = null;
  for (const match of preferred) {
    const candidates = voices
      .filter((voice) => match.test(voice.name) || match.test(voice.lang))
      .sort((a, b) => voiceNaturalScore(b) - voiceNaturalScore(a));
    hit = candidates[0] || null;
    if (hit && voiceNaturalScore(hit) >= -20) break;
    hit = null;
  }
  if (!hit) {
    const langPrefix = { hi: /^hi/i, ta: /^ta/i, ml: /^ml/i, te: /^te/i, kn: /^kn/i, en: /^en/i }[key] || /^en/i;
    hit = voices
      .filter((voice) => langPrefix.test(voice.lang))
      .sort((a, b) => voiceNaturalScore(b) - voiceNaturalScore(a))[0] || null;
  }
  if (hit) lockedVoices[key] = hit.voiceURI;
  return hit;
}

/** Make punctuation speakable: space after stops, real sentence breaks. */
function prepSpeechText(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .replace(/\s*([.!?।])\s*/g, "$1 ")
    .replace(/\s*([,;:])\s*/g, "$1 ")
    .replace(/\s*([-–—])\s*/g, " $1 ")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.!?।])/g, "$1")
    .trim();
}

function hasIndicScript(text) {
  return /[\u0B80-\u0BFF\u0900-\u097F\u0D00-\u0D7F\u0C00-\u0C7F\u0C80-\u0CFF]/.test(String(text || ""));
}

function isPunctuationOnly(text) {
  return !/[0-9A-Za-z\u0B80-\u0BFF\u0900-\u097F\u0D00-\u0D7F\u0C00-\u0C7F\u0C80-\u0CFF]/.test(String(text || ""));
}

function pause(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
    let watch = 0;
    let last = -1;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(watch);
      player.onended = null;
      player.onerror = null;
      player.onplaying = null;
      resolve(ok);
    };
    // Wait until the clip finishes. Stopping at a fixed 12s cut the last words.
    const schedule = () => {
      clearTimeout(watch);
      const duration = Number.isFinite(player.duration) && player.duration > 0 ? player.duration : 0;
      const remaining = duration ? Math.max(0.4, duration - player.currentTime) : 4;
      watch = setTimeout(() => {
        const now = player.currentTime || 0;
        const moving = now > last + 0.04;
        last = now;
        if (!player.ended && moving) {
          schedule();
          return;
        }
        done(now > 0.15);
      }, Math.min(8000, remaining * 1000 + 700));
    };
    armToken += 1;
    player.muted = false;
    player.volume = 1;
    player.onended = () => done(true);
    player.onerror = () => done(false);
    player.onplaying = () => schedule();
    player.src = url;
    schedule();
    player.play().catch(() => done(false));
  });
}

function speakBrowserChunk(text, lang) {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    if (!text || !synth || isPunctuationOnly(text)) {
      resolve();
      return;
    }
    synth.resume?.();
    const utterance = new SpeechSynthesisUtterance(text);
    const key = voiceKey(lang);
    let voice = pickVoice(lang);
    // Wrong-language voices skip Indic letters and only speak "period" / "comma".
    if (hasIndicScript(text) && voice && !voice.lang.toLowerCase().startsWith(key)) {
      voice = null;
    }
    if (hasIndicScript(text) && !voice) {
      // No Malayalam/Tamil/Hindi voice installed — do not mangle the script.
      resolve();
      return;
    }
    utterance.lang = voice?.lang
      || ({ hi: "hi-IN", ta: "ta-IN", ml: "ml-IN", te: "te-IN", kn: "kn-IN" }[key] || "en-IN");
    if (voice) utterance.voice = voice;
    utterance.pitch = 1;
    utterance.rate = key === "en" ? 0.92 : 0.94;
    let settled = false;
    let waited = 0;
    const limit = Math.min(45000, Math.max(8000, text.length * 90 + 2500));
    let watch = 0;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(watch);
      resolve();
    };
    // Chrome pauses SpeechSynthesis until resume(), and a short timer was cutting the last words.
    const poke = () => {
      waited += 1000;
      if (synth.speaking || synth.pending) {
        if (waited >= limit) {
          synth.cancel();
          done();
          return;
        }
        synth.resume?.();
        watch = setTimeout(poke, 1000);
        return;
      }
      done();
    };
    watch = setTimeout(poke, 1000);
    utterance.onend = done;
    utterance.onerror = done;
    synth.speak(utterance);
  });
}

async function speakBrowser(text, lang, onDone) {
  const synth = window.speechSynthesis;
  if (!text || !synth) {
    onDone();
    return;
  }
  synth.cancel();
  const key = voiceKey(lang);
  // If Indic text has no matching installed voice, speak nothing here (caller may use English).
  if (hasIndicScript(text) && !pickVoice(key)) {
    onDone();
    return;
  }
  await speakBrowserChunk(prepSpeechText(text), lang);
  onDone();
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
  const english = prepSpeechText(en || say);
  const regional = prepSpeechText(say);
  const lines = lang === "en"
    ? [{ text: english, lang: "en" }]
    : [{ text: regional, lang, englishFallback: english }]
      .concat(english && english !== regional ? [{ text: english, lang: "en" }] : []);
  const run = async () => {
    // One clip per line. The neural voice already pauses at periods; extra clips leave gaps.
    const jobs = [];
    for (const line of lines) {
      const text = prepSpeechText(line.text);
      if (!text || isPunctuationOnly(text)) continue;
      jobs.push({
        text,
        lang: line.lang,
        englishFallback: line.englishFallback || "",
        pauseAfter: 180,
      });
    }
    const clips = await Promise.all(jobs.map(async (job) => {
      const key = voiceKey(job.lang);
      if (speakPath[key] === "browser") return null;
      return fetchClip(job.text, job.lang);
    }));
    if (speakGeneration !== generation) {
      for (const url of clips) if (url) URL.revokeObjectURL(url);
      return;
    }
    let spokeRegional = false;
    for (let i = 0; i < jobs.length; i += 1) {
      if (speakGeneration !== generation) break;
      const job = jobs[i];
      const key = voiceKey(job.lang);
      const url = clips[i];
      let played = false;
      if (url) {
        played = await playUrl(url);
        URL.revokeObjectURL(url);
        clips[i] = null;
      }
      if (played) {
        speakPath[key] = "neural";
        if (key !== "en") spokeRegional = true;
      } else if (key === "en" || pickVoice(key)) {
        speakPath[key] = "browser";
        await new Promise((resolve) => speakBrowser(job.text, job.lang, resolve));
        if (key !== "en") spokeRegional = true;
      } else if (job.englishFallback && !spokeRegional) {
        // No Malayalam/Tamil/Hindi voice: speak English once instead of punctuation-only garbage.
        speakPath.en = speakPath.en || "browser";
        await new Promise((resolve) => speakBrowser(job.englishFallback, "en", resolve));
        spokeRegional = true;
        // Skip remaining regional chunks; English line may follow separately.
        while (i + 1 < jobs.length && jobs[i + 1].lang !== "en") i += 1;
      }
      if (i < jobs.length - 1) await pause(job.pauseAfter || 300);
    }
    for (const url of clips) if (url) URL.revokeObjectURL(url);
    endTurn(generation);
  };
  run();
}

let stockEpoch = 0;

function applyStock(id, stock) {
  stockEpoch += 1;
  setStock(id, stock);
}

async function postMovement(id, kind, body) {
  const attempt = () => fetch(`/api/catalog/items/${encodeURIComponent(id)}/${kind}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let response = await attempt();
  if (response.status === 401) response = await attempt();
  const payload = await response.json().catch(() => ({}));
  return { response, payload };
}

async function syncStock(beforeLines) {
  const finished = [];
  const current = new Set(session.bill.map((line) => line.lineId).filter(Boolean));
  const removed = beforeLines.filter((line) => line.sold && line.saleId && line.lineId && !line.paid && !current.has(line.lineId));
  try {
    for (const line of removed) {
      const item = catalog.find((row) => row.id === line.id);
      const { response, payload } = await postMovement(line.id, "return", {
        quantity: line.amount,
        saleId: line.saleId,
        lineId: line.lineId,
      });
      if (response.ok) applyStock(line.id, payload.stock);
      else {
        session.bill.push(line);
        return { finished, shortage: unrecordedReply(item, session.language) };
      }
    }
    for (const line of [...session.bill]) {
      if (line.sold) continue;
      if (!line.lineId) line.lineId = globalThis.crypto?.randomUUID?.() || `line-${Date.now()}`;
      const item = catalog.find((row) => row.id === line.id);
      const { response, payload } = await postMovement(line.id, "sale", {
        quantity: line.amount,
        lineId: line.lineId,
      });
      if (response.ok) {
        applyStock(line.id, payload.stock);
        line.sold = true;
        line.saleId = payload.saleId;
        if (item && Number(payload.stock) <= 0) finished.push(item);
        continue;
      }
      const index = session.bill.indexOf(line);
      if (index >= 0) session.bill.splice(index, 1);
      if (Number.isFinite(Number(payload.stock))) applyStock(line.id, payload.stock);
      if (response.status === 409 && item && Number(item.stock) <= 0) {
        session.pending = null;
        return { finished, shortage: noteIfFinished({ say: "", en: "", location: item, added: null }, item, 0, session.language) };
      }
      if (response.status === 409 && item) {
        session.pending = { item, stage: "qty", amount: null };
        return { finished, shortage: shortageReply(item, session.language) };
      }
      return { finished, shortage: unrecordedReply(item, session.language) };
    }
  } catch (error) {
    console.warn("stock", error);
    return { finished, shortage: unrecordedReply(null, session.language) };
  }
  return { finished, shortage: null };
}

function stageOf() {
  if (session.pending?.stage === "entrance") return "entrance";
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

function projectReply(result) {
  const line = String(result?.en || "").trim();
  if (!line) return false;
  return !/^Say the item again\.?$/i.test(line);
}

async function askGrok(text, stage) {
  try {
    const response = await fetch("/api/understand", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        stage,
        language: session.language,
        asked: lastAsked,
      }),
    });
    if (!response.ok) return null;
    const payload = await response.json();
    const line = String(payload.text || "").trim();
    if (!line) return null;
    return {
      text: line,
      source: payload.source || "grok",
      language: payload.language || "",
    };
  } catch (error) {
    console.warn("grok assist", error);
    return null;
  }
}

async function handleTranscript(transcript, alternatives = []) {
  const text = String(transcript || "").trim();
  if (!text) return;
  if (Date.now() < ignoreUntil) return;
  if (speaking || handlingTurn) {
    queued = text;
    interim.textContent = text;
    return;
  }
  const now = Date.now();
  if (text === lastHeard && now - lastAt < 900) return;
  lastHeard = text;
  lastAt = now;
  pending = "";
  handlingTurn = true;
  armPlayer();
  const billBefore = session.bill.map((line) => ({ ...line }));
  const stage = stageOf();
  const priorLang = session.language;
  // Simple rule: regional speech → lock that language for bilingual reply + English line.
  lockShopperLanguage(text, alternatives);
  session.tone = hearTone(text);
  try {
    const before = snapshotSession();
    let picked = { heard: text, interpreted: text };
    let interpreted = text;
    let result = null;

    // The door question and a category aisle stay local. Gemini was turning
    // "left" into "from the entrance", which asked for the door again.
    const choosingDoor = session.pending?.stage === "entrance";
    const namingCategory = categoryAsk(text);
    if (choosingDoor || namingCategory) {
      interpreted = text;
      result = resolveUtterance(text, session);
    } else {
    step.textContent = "Thinking…";
    const assist = await askGrok(text, stage);
    if (assist?.text) {
      const parsed = parseAssist(assist.text);
      if (["polite", "urgent", "frustrated"].includes(parsed.tone) && ["plain", "brief"].includes(session.tone)) {
        session.tone = parsed.tone;
      }
      noteLearned(text, parsed.command);
      try { sessionStorage.setItem(LEARNED_KEY, JSON.stringify(learnedSnapshot())); } catch { /* this tab still keeps the phrase in memory */ }
      const rawAssist = parsed.command;
      const classified = /^(missing:\s*.+|not an item)$/i.test(rawAssist);
      const assisted = classified ? rawAssist : (normalizeUtterance(rawAssist, stage) || rawAssist);
      lockShopperLanguage(text, alternatives);
      if (isRegionalLang(parsed.language) && !isRegionalLang(languageOf(text))) {
        session.language = parsed.language;
      }
      const assistedResult = resolveUtterance(assisted, session);
      if (projectReply(assistedResult)) {
        picked = { heard: text, interpreted: assisted };
        interpreted = assisted;
        result = assistedResult;
      } else {
        restoreSession(before);
        lockShopperLanguage(text, alternatives);
      }
    }
    }

    if (!result) {
      const taught = learnedPhrase(text);
      if (taught) {
        picked = { heard: text, interpreted: taught };
        interpreted = taught;
        result = resolveUtterance(taught, session);
      }
    }

    if (!result) {
      const candidates = [
        text,
        ...alternatives,
        ...asrRepairCandidates(text),
        ...alternatives.flatMap((alt) => asrRepairCandidates(alt)),
      ];
      picked = pickInterpretation(candidates, stage);
      interpreted = picked.interpreted || text;
      result = resolveUtterance(interpreted, session);
    }

    // Keep reply language tied to what the shopper spoke, not Gemini's English rewrite.
    lockShopperLanguage(text, alternatives);
    if (isRegionalLang(session.language) && result.en && result.say === result.en) {
      restoreSession(before);
      lockShopperLanguage(text, alternatives);
      result = resolveUtterance(interpreted, session);
    }
    const stockUpdate = await syncStock(billBefore);
    if (stockUpdate?.shortage) result = stockUpdate.shortage;
    else if (result?.added && stockUpdate?.finished?.length) {
      for (const item of stockUpdate.finished) result = noteIfFinished(result, item, 0, session.language);
    }
    lastAsked = result.en || "";
    showTurn(picked.heard || text, result);
    if (result.pay) startPayment();
    showPlace(result);
    renderBill();
    saveSession();
    speak(result.say, result.en, session.language);
    if (session.language !== priorLang && asrLang() !== asrLangCode) {
      try {
        recognition?.abort?.();
      } catch {
        /* ignore */
      }
      recognition = null;
    }
  } catch (error) {
    console.warn("handleTranscript", error);
  } finally {
    handlingTurn = false;
  }
}

function listen() {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech) {
    title.textContent = "Voice unavailable";
    heard.textContent = "This browser has no speech recognition.";
    return;
  }
  if (speaking || captureMisses >= 3) return;
  const wantedLang = asrLang();
  const fresh = !recognition || listenCycles > 40 || asrLangCode !== wantedLang;
  if (fresh && !inputPrimed) {
    if (priming) return;
    priming = primeInput().finally(() => {
      priming = null;
    });
    priming.then(() => {
      inputPrimed = true;
      if (!speaking && captureMisses < 3) listen();
    });
    return;
  }
  if (fresh) inputPrimed = false;
  if (!recognition || listenCycles > 40 || asrLangCode !== wantedLang) {
    try {
      recognition?.abort?.();
    } catch {
      /* ignore */
    }
    recognition = new Speech();
    listenCycles = 0;
    asrLangCode = wantedLang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = wantedLang;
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
        captureMisses = 0;
        // When Wispr Flow is live, Chrome is only a live caption — Flow owns finals.
        if (!wisprReady) handleTranscript(finalText, alternatives);
        else interim.textContent = finalText.trim();
      }
    };
    recognition.onend = () => {
      starting = false;
      listenCycles += 1;
      const leftover = pending.trim();
      pending = "";
      if (leftover && !wisprReady && !speaking && Date.now() >= ignoreUntil) handleTranscript(leftover);
      if (!speaking && captureMisses < 3) setTimeout(listen, 280);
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
      if (event.error === "audio-capture") {
        captureMisses += 1;
        recognition = null;
        inputPrimed = false;
        step.textContent = "The headset microphone did not open.";
        if (captureMisses >= 3) {
          title.textContent = "Microphone unavailable";
          heard.textContent = "The headset mic is not reaching the page. Tap once to try again.";
        }
        return;
      }
      if (event.error === "network" || event.error === "aborted") {
        recognition = null;
      }
    };
  }
  title.textContent = "Listening";
  document.body.classList.add("listening");
  document.body.classList.remove("speaking");
  recognition.lang = asrLangCode;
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
    wisprReady = Boolean(status.wispr);
    grokReady = Boolean(status.understand || status.grok);
    razorpayReady = Boolean(status.razorpay);
    razorpayLive = Boolean(status.razorpayLive);
    if (session.bill.length) renderBill();
    try {
      const saved = JSON.parse(sessionStorage.getItem(LEARNED_KEY) || "null");
      if (saved) applyLearned(saved);
    } catch {
      /* a bad saved phrase book does not block the shop */
    }
    cloud.textContent = status.message
      || (wisprReady
        ? (grokReady ? "Wispr + Grok ready" : "Wispr Flow ready")
        : grokReady
          ? "Grok assist ready"
          : "Local catalog");
    if (wisprReady) runWisprLoop();
  } catch {
    wisprReady = false;
    grokReady = false;
    cloud.textContent = "Local catalog";
  }
}

langPill.textContent = languageName[session.language] || "English";
if (session.bill.length) renderBill();
if (session.pending?.stage === "qty") step.textContent = "How much do you need?";
if (session.pending?.stage === "bill") step.textContent = "Add it to the bill?";
async function refreshCatalog() {
  const seen = stockEpoch;
  try {
    const [response, shopResponse] = await Promise.all([
      fetch("/api/catalog/items"),
      fetch("/api/catalog/shop"),
    ]);
    if (shopResponse.ok) {
      const shop = await shopResponse.json();
      shopPay = { upiId: String(shop.upiId || ""), payee: String(shop.payee || "") };
      if (session.bill.length) renderBill();
    }
    if (!response.ok || seen !== stockEpoch) return;
    const payload = await response.json();
    if (seen !== stockEpoch) return;
    replaceCatalog(payload.items);
  } catch {
    /* seed catalog remains the aisle list */
  }
}

async function claimPayment() {
  const params = new URLSearchParams(location.search);
  if (!params.has("paid")) return;
  const failed = params.get("paid") === "0";
  history.replaceState(null, "", location.pathname);
  if (failed) {
    showTurn("Payment", {
      say: "Razorpay did not take the payment. The bill is still open.",
      en: "Razorpay did not take the payment. The bill is still open.",
    });
    renderBill();
    return;
  }
  try {
    const response = await fetch("/api/pay/result");
    const payload = await response.json().catch(() => ({}));
    const paise = Math.round(billTotal(session) * 100);
    if (!response.ok || !payload.ok || (session.bill.length && payload.paise !== paise)) {
      showTurn("Payment", {
        say: "Razorpay did not confirm this bill. It is still open.",
        en: "Razorpay did not confirm this bill. It is still open.",
      });
      renderBill();
      return;
    }
    for (const line of session.bill) line.paid = true;
    settlePaidBill();
  } catch (error) {
    console.warn("razorpay", error);
  }
}

if (session.stand && (session.stand.x < 0 || session.stand.y < 0 || session.stand.x > MAP_W || session.stand.y > MAP_H)) {
  session.stand = null;
}
renderFloor(document.querySelector("#floor"));
showDoor(session.entrance);
{
  const guided = catalog.find((row) => row.id === session.guidedId) || null;
  if (guided && guided.stock !== 0) markAisle(guided, session.stand);
  else markAisle(null);
}
armMotion();
document.addEventListener("pointerdown", () => {
  const ask = window.DeviceMotionEvent?.requestPermission;
  if (typeof ask === "function") ask.call(window.DeviceMotionEvent).catch(() => {});
}, { once: true });
loadStatus();
refreshCatalog();
claimPayment();
setInterval(refreshCatalog, 15000);
window.speechSynthesis?.getVoices?.();
window.speechSynthesis?.addEventListener?.("voiceschanged", () => {
  window.speechSynthesis.getVoices();
  // Re-resolve locked URIs only; do not pick a new voice family mid-session.
  for (const key of Object.keys(lockedVoices)) {
    if (!lockedVoices[key]) pickVoice(key);
  }
});
// Prefetch and lock voices as soon as the browser exposes them.
pickVoice("en");
pickVoice("ta");
pickVoice("hi");
pickVoice("ml");
pickVoice("te");
pickVoice("kn");
listen();
navigator.mediaDevices?.addEventListener?.("devicechange", () => {
  clearTimeout(deviceTimer);
  deviceTimer = setTimeout(() => {
    inputPrimed = false;
    captureMisses = 0;
    try {
      recognition?.abort();
    } catch {
      /* already stopped */
    }
    recognition = null;
    if (!speaking) listen();
  }, 400);
});
document.addEventListener("pointerdown", () => {
  if (captureMisses < 3) return;
  captureMisses = 0;
  inputPrimed = false;
  recognition = null;
  listen();
});
window.addEventListener("shopper-say", (event) => {
  const text = typeof event.detail === "string" ? event.detail : "";
  if (text) handleTranscript(text);
});

function startDepth() {
  const far = document.querySelector(".atmosphere-far");
  const near = document.querySelector(".atmosphere-near");
  if (!far || !near) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const fine = matchMedia("(pointer: fine)").matches;
  let px = 0;
  let py = 0;
  let scroll = 0;
  let frame = 0;
  const draw = () => {
    frame = 0;
    far.style.transform = `translate3d(${scroll * -36 + px * -18}px, ${scroll * -24 + py * -12}px, 0)`;
    near.style.transform = `translate3d(${scroll * -70 + px * -36}px, ${scroll * -48 + py * -22}px, 0)`;
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };
  if (fine) {
    window.addEventListener("pointermove", (event) => {
      px = event.clientX / innerWidth - 0.5;
      py = event.clientY / innerHeight - 0.5;
      schedule();
    }, { passive: true });
  }
  window.addEventListener("scroll", () => {
    scroll = Math.min(1, window.scrollY / 520);
    schedule();
  }, { passive: true });
}

startDepth();
