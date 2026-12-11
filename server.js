import dns from "node:dns";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { catalog } from "./public/catalog.js";
import { bearer } from "./services/lib/jwt.js";
import { handleAuth } from "./services/auth/server.js";
import { createCatalogItem, deleteCatalogItem, readCatalog, readShop, returnItem, saveShop, sellItem, updateCatalogItem } from "./services/catalog/server.js";
import { createBudget } from "./budget.js";

dns.setDefaultResultOrder("ipv4first");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "public");
const port = Number(process.env.PORT || 3000);

function loadEnvFile() {
  let text = "";
  try {
    text = fs.readFileSync(path.join(__dirname, ".env"), "utf8");
  } catch {
    return;
  }
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const eq = trimmed.indexOf("=");
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (key && process.env[key] == null) process.env[key] = value;
  }
}

loadEnvFile();

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

function grokEnabled() {
  return Boolean(process.env.XAI_API_KEY) && process.env.USE_GROK !== "0" && process.env.USE_GROK !== "gemini";
}

function geminiEnabled() {
  return Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY)
    && process.env.USE_GEMINI !== "0";
}

function understandEnabled() {
  return geminiEnabled() || grokEnabled();
}

function understandProvider() {
  if (geminiEnabled()) return "gemini";
  if (grokEnabled()) return "grok";
  return "local";
}

function speechStatus() {
  const provider = understandProvider();
  const grok = grokEnabled();
  const gemini = geminiEnabled();
  const wispr = Boolean(process.env.WISPR_API_KEY);
  const understand = understandEnabled();
  let message = "Local catalog";
  if (wispr && understand) message = `Wispr + ${provider} ready`;
  else if (wispr) message = "Wispr Flow ready";
  else if (provider === "gemini") message = "Gemini assist ready";
  else if (provider === "grok") message = "Grok assist ready";
  else message = "Local catalog · add GEMINI_API_KEY or XAI_API_KEY";
  return {
    provider,
    wispr,
    sarvam: Boolean(process.env.SARVAM_API_KEY),
    grok,
    gemini,
    understand,
    razorpay: razorpayReady(),
    razorpayLive: String(process.env.RAZORPAY_KEY_ID || "").startsWith("rzp_live_"),
    budget: budget.snapshot(),
    message,
  };
}

function clientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req.socket?.remoteAddress || "";
}

const budget = createBudget({
  geminiDaily: Number(process.env.GEMINI_DAILY_CAP || 16),
  grokDaily: Number(process.env.GROK_DAILY_CAP || 40),
  assistBurst: Number(process.env.ASSIST_IP_BURST || 8),
  assistDaily: Number(process.env.ASSIST_IP_DAILY || 24),
  speechBurst: Number(process.env.SPEAK_IP_BURST || 40),
}, () => Date.now(), process.env.BUDGET_PATH || path.join(__dirname, "data", "budget.json"));

function understandSystemPrompt(stageHint, language, situation) {
  return [
              "You are the ear of a supermarket voice shopper.",
              "Rewrite the shopper's line into ONE short command the local catalog engine can run.",
              "Never invent aisles, prices, stock, or products outside the catalog.",
              "ASR often mangles Tamil/Hindi/Malayalam into English gibberish — recover meaning from context.",
              "The app will reply in the shopper's regional language plus English; you only rewrite the command.",
    "",
    "Output rules (one line only, no quotes, no explanation):",
    "- yes/no bill confirm → exactly: yes   or   no",
    "- quantity → like: 1 kg   or   2   or   0.5 kg",
    "- find item → one catalog alias (onion, vengayam, paal, doodh, thakkali, savala, …)",
    "- milk/tomato variant → standard | toned | slim | country | bangalore",
    "- browse store → what is in the store",
    "- Hindi list of the shop (kya kya hai, kaun kaun se items hain, dukaan mein kya hai, store mein kya saman hai) → what is in the store",
    "- help → help",
    "- bill → what is on my bill",
    "- pay → pay",
    "- clear → clear bill",
    "- remove → remove onion   (use a catalog alias)",
    "- unknown grocery not in catalog → where is the mango   (keep the asked name)",
    "- off-topic / noise → help",
    "",
    `Stage: ${stageHint}`,
    `Language hint: ${language || "unknown"}`,
    `Last assistant ask: ${situation}`,
    "",
    "Catalog (id: aliases):",
    catalogBrief(),
  ].join("\n");
}

function languageHintFromLine(line) {
  if (/\b(doodh|papita|tamatar|pyaaz|chawal|kela|kahan)\b/i.test(line) || /[\u0900-\u097F]/.test(line)) {
    return "hi";
  }
  if (/\b(paal|vengayam|thakkali|pappaali|vazhai|arisi|vaanganum)\b/i.test(line) || /[\u0B80-\u0BFF]/.test(line)) {
    return "ta";
  }
  if (/\b(savala|ulli|evide)\b/i.test(line) || /[\u0D00-\u0D7F]/.test(line)) {
    return "ml";
  }
  if (/\b(ullipaya|paalu|biyyam|boppayi)\b/i.test(line) || /[\u0C00-\u0C7F]/.test(line)) return "te";
  if (/\b(eerulli|haalu|akki|balehannu)\b/i.test(line) || /[\u0C80-\u0CFF]/.test(line)) return "kn";
  return "";
}

function cleanUnderstandLine(raw) {
  return String(raw || "")
    .trim()
    .split("\n")[0]
    .replace(/^["']|["']$/g, "")
    .replace(/^(rewrite|output|answer)\s*:\s*/i, "")
    .slice(0, 100);
}

function catalogBrief() {
  return catalog
    .map((item) => `${item.id}: ${item.aliases.slice(0, 8).join(", ")}`)
    .join("\n");
}

function catalogDictionary() {
  const words = new Set();
  for (const item of catalog) {
    words.add(item.name);
    for (const alias of item.aliases) {
      const value = String(alias || "").trim();
      if (value) words.add(value);
    }
  }
  // Shopping phrases that help Flow recover Tamil / Hindi / Malayalam grocery speech.
  for (const extra of [
    "paal", "paal packet", "vengayam", "thakkali", "pyaaz", "doodh", "savala", "ulli",
    "vaanganum", "venum", "kahan hai", "evide", "billil serthudunga", "aavin",
  ]) words.add(extra);
  return [...words].slice(0, 80);
}

function wisprLanguages(lang) {
  const key = String(lang || "").toLowerCase();
  // Tamil is not auto-detected by Flow — force it when the ear is Tamil.
  if (key === "ta" || key === "ta-in" || key === "tamil") return ["ta"];
  if (key === "hi" || key === "hi-in" || key === "hindi") return ["hi"];
  if (key === "ml" || key === "ml-in" || key === "malayalam") return ["ml"];
  if (key === "te" || key === "te-in" || key === "telugu") return ["te"];
  if (key === "kn" || key === "kn-in" || key === "kannada") return ["kn"];
  if (key === "en" || key === "en-in" || key === "english") return ["en"];
  // Auto: English + Hindi detect; Tamil/Malayalam need an explicit ear tap.
  return ["en", "hi"];
}

async function transcribeWithWispr(audioBase64, lang) {
  const key = process.env.WISPR_API_KEY;
  if (!key) return { text: "", source: "none", language: "" };
  const audio = String(audioBase64 || "").replace(/^data:audio\/\w+;base64,/, "").trim();
  if (!audio) return { text: "", source: "wispr", language: "" };
  const languages = wisprLanguages(lang);
  const response = await fetch("https://platform-api.wisprflow.ai/api/v1/dash/api", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      audio,
      language: languages,
      context: {
        app: { name: "Voice shopper", type: "ai" },
        dictionary_context: catalogDictionary(),
        content_text: "Supermarket voice shopper. Catalog items: onion, milk, banana, tomato, rice, bread, papaya. Shopper may speak Tamil, Hindi, Malayalam, or English.",
        textbox_contents: { before_text: "", selected_text: "", after_text: "" },
      },
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`wispr ${response.status}: ${detail.slice(0, 200)}`);
  }
  const payload = await response.json();
  return {
    text: String(payload.text || payload.transcript || "").trim(),
    source: "wispr",
    language: String(payload.detected_language || languages[0] || ""),
  };
}

async function understandWithGemini(heard, stageHint, language, situation) {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) return null;
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: understandSystemPrompt(stageHint, language, situation) }] },
      contents: [{ role: "user", parts: [{ text: heard }] }],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 48,
      },
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`gemini ${response.status}: ${detail.slice(0, 200)}`);
  }
  const data = await response.json();
  const line = cleanUnderstandLine(
    data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join(" ") || "",
  );
  if (!line) return null;
  return { text: line, source: "gemini", language: languageHintFromLine(line) };
}

async function understandWithGrok(heard, stageHint, language, situation) {
  const key = process.env.XAI_API_KEY;
  if (!key) return null;
  const response = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.GROK_MODEL || "grok-4.7",
      temperature: 0,
      max_tokens: 48,
      reasoning_effort: "low",
      messages: [
        { role: "system", content: understandSystemPrompt(stageHint, language, situation) },
        { role: "user", content: heard },
      ],
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`grok ${response.status}: ${detail.slice(0, 200)}`);
  }
  const data = await response.json();
  const line = cleanUnderstandLine(data.choices?.[0]?.message?.content || "");
  if (!line) return null;
  return { text: line, source: "grok", language: languageHintFromLine(line) };
}

async function understand(text, stage, language, asked, ip) {
  const heard = String(text || "").trim().slice(0, 400);
  if (!heard || !understandEnabled()) {
    return { text: heard, source: "catalog", language: "" };
  }
  if (!budget.takeAssist(ip || "unknown")) {
    console.info("assist budget: shopper cap, staying on catalog");
    return { text: "", source: "catalog", language: "" };
  }
  const situation = String(asked || "").trim().slice(0, 240)
    || "The shopper just started and may name one or more items.";
  const stageHint = String(stage || "find");

  // Prefer Gemini when a key is present; fall back to Grok.
  if (geminiEnabled()) {
    if (!budget.takeProvider("gemini")) console.info("assist budget: gemini daily cap");
    else {
      try {
        const gemini = await understandWithGemini(heard, stageHint, language, situation);
        if (gemini?.text) return gemini;
      } catch (error) {
        console.error("gemini", error.message || error);
      }
    }
  }
  if (grokEnabled()) {
    if (!budget.takeProvider("grok")) console.info("assist budget: grok daily cap");
    else {
      try {
        const grok = await understandWithGrok(heard, stageHint, language, situation);
        if (grok?.text) return grok;
      } catch (error) {
        console.error("grok", error.message || error);
      }
    }
  }
  return { text: "", source: "catalog", language: "" };
}

function neuralVoice(lang) {
  if (lang === "hi") return "hi-IN-SwaraNeural";
  if (lang === "ta") return "ta-IN-PallaviNeural";
  if (lang === "ml") return "ml-IN-SobhanaNeural";
  if (lang === "te") return "te-IN-ShrutiNeural";
  if (lang === "kn") return "kn-IN-SapnaNeural";
  if (lang === "en") return "en-IN-NeerjaNeural";
  return "";
}

function neuralVoiceFallback(lang) {
  if (lang === "ml") return "ml-IN-MidhunNeural";
  if (lang === "te") return "te-IN-MohanNeural";
  if (lang === "kn") return "kn-IN-GaganNeural";
  if (lang === "hi") return "hi-IN-MadhurNeural";
  if (lang === "ta") return "ta-IN-ValluvarNeural";
  if (lang === "en") return "en-IN-PrabhatNeural";
  return "";
}

function prepSpeechText(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .replace(/\s*([.!?।])\s*/g, "$1 ")
    .replace(/\s*([,;:])\s*/g, "$1 ")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.!?।])/g, "$1")
    .trim();
}

function synthesizeOnce(text, voice) {
  const file = path.join(os.tmpdir(), `voice-shopper-${randomUUID()}.mp3`);
  // Slightly slower + soft pitch reads more naturally than default robotic pace.
  const script = [
    "import asyncio, edge_tts, sys",
    "async def main():",
    "    await edge_tts.Communicate(sys.argv[1], sys.argv[2], rate='-8%', pitch='+0Hz').save(sys.argv[3])",
    "asyncio.run(main())",
  ].join("\n");
  return new Promise((resolve, reject) => {
    const child = spawn("python3", ["-c", script, text, voice, file]);
    let err = "";
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      fs.unlink(file, () => {});
      reject(error instanceof Error ? error : new Error(String(error || "speech failed")));
    };
    child.on("error", fail);
    child.stderr.on("data", (chunk) => {
      err += chunk;
    });
    child.on("close", (code) => {
      if (code !== 0) {
        fail(new Error(err || "speech failed"));
        return;
      }
      fs.readFile(file, (error, data) => {
        if (error) {
          fail(error);
          return;
        }
        if (!data?.length) {
          fail(new Error("empty speech"));
          return;
        }
        if (settled) return;
        settled = true;
        fs.unlink(file, () => {});
        resolve(data);
      });
    });
  });
}

async function synthesize(text, lang) {
  const primary = neuralVoice(lang);
  const secondary = neuralVoiceFallback(lang);
  const spoken = prepSpeechText(text).slice(0, 500);
  if (!primary || !spoken) return Promise.reject(new Error("no voice"));
  const voices = [primary, secondary].filter(Boolean);
  let lastError = null;
  for (const voice of voices) {
    try {
      return await synthesizeOnce(spoken, voice);
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 300));
      try {
        return await synthesizeOnce(spoken, voice);
      } catch (retryError) {
        lastError = retryError || error;
      }
    }
  }
  throw lastError || new Error("speech failed");
}

function razorpayReady() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

function payError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function billPaise(lines) {
  if (!Array.isArray(lines) || !lines.length || lines.length > 40) throw payError(400, "bill required");
  const items = readCatalog();
  let paise = 0;
  const summary = [];
  for (const line of lines) {
    const item = items.find((row) => row.id === line?.id);
    const amount = Math.round(Number(line?.amount) * 1000) / 1000;
    if (!item || item.price == null || !Number.isFinite(amount) || amount <= 0 || amount > 1000) {
      throw payError(400, "bill required");
    }
    const linePaise = Math.round(Number(item.price) * amount * 100);
    if (linePaise < 1) throw payError(400, "bill required");
    paise += linePaise;
    summary.push(`${item.name} ${amount}`);
  }
  if (paise < 100) throw payError(400, "minimum one rupee");
  return { paise, summary: summary.join(", ").slice(0, 240) };
}

const issuedOrders = new Map();

function rememberOrder(orderId, paise) {
  const now = Date.now();
  for (const [id, row] of issuedOrders) {
    if (now - row.at > 30 * 60 * 1000) issuedOrders.delete(id);
  }
  issuedOrders.set(orderId, { paise, at: now });
}

async function createRazorpayOrder(lines) {
  const { paise, summary } = billPaise(lines);
  if (!razorpayReady()) throw payError(503, "Razorpay keys are not set");
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: paise,
      currency: "INR",
      receipt: `vs${Date.now()}`.slice(0, 40),
      notes: { bill: summary },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401) throw payError(401, "Razorpay did not accept the shop keys");
  if (!response.ok || !payload.id) throw payError(500, "Razorpay did not open the payment");
  rememberOrder(payload.id, paise);
  return {
    keyId: process.env.RAZORPAY_KEY_ID,
    orderId: payload.id,
    amount: payload.amount,
    currency: payload.currency || "INR",
  };
}

async function confirmedPayment(orderId, paymentId, signature) {
  if (!razorpayReady()) throw payError(503, "Razorpay keys are not set");
  if (!orderId || !paymentId || !paymentMatches(orderId, paymentId, signature)) {
    throw payError(400, "payment was not verified");
  }
  const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
  const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: `Basic ${auth}` },
  });
  const payment = await response.json().catch(() => ({}));
  if (!response.ok || payment.order_id !== orderId) throw payError(400, "payment was not verified");
  if (payment.status !== "captured" && payment.status !== "authorized") throw payError(400, "payment was not verified");
  const issued = issuedOrders.get(orderId);
  if (issued && issued.paise !== Number(payment.amount)) throw payError(409, "the bill changed before payment");
  issuedOrders.delete(orderId);
  return { ok: true, paymentId, paise: Number(payment.amount), orderId };
}

function sealPaid(paise, orderId) {
  const body = Buffer.from(JSON.stringify({
    paise,
    orderId,
    exp: Date.now() + 10 * 60 * 1000,
  })).toString("base64url");
  const sig = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function openPaid(token) {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig || !process.env.RAZORPAY_KEY_SECRET) return null;
  const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update(body).digest("base64url");
  const given = Buffer.from(sig);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload.exp || payload.exp < Date.now() || !Number.isFinite(payload.paise)) return null;
    return payload;
  } catch {
    return null;
  }
}

function cookieValue(req, name) {
  const parts = String(req.headers.cookie || "").split(";");
  for (const part of parts) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

function paymentCookie(token, req) {
  const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  const value = token ? `${token}; Max-Age=600` : "; Max-Age=0";
  return `vs-paid=${value}; HttpOnly; Path=/; SameSite=Lax${secure}`;
}

function redirect(res, location, cookie) {
  res.writeHead(302, {
    Location: location,
    "Cache-Control": "no-store",
    ...(cookie ? { "Set-Cookie": cookie } : {}),
  });
  res.end();
}

function paymentMatches(orderId, paymentId, signature) {
  const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET || "")
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
  const given = Buffer.from(String(signature || ""));
  const wanted = Buffer.from(expected);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}

function readText(req, maxBytes = 1_000_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        fail(new Error("too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString());
    });
    req.on("error", fail);
  });
}

function readJson(req) {
  return readText(req).then((text) => JSON.parse(text || "{}"));
}

function readFields(req) {
  return readText(req).then((text) => {
    const type = String(req.headers["content-type"] || "");
    if (type.includes("application/json")) return JSON.parse(text || "{}");
    return Object.fromEntries(new URLSearchParams(text));
  });
}

function send(res, status, body, type) {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  if (url.pathname === "/health") {
    send(res, 200, JSON.stringify({ ok: true, role: "shopper" }), "application/json; charset=utf-8");
    return;
  }
  const movement = url.pathname.match(/^\/api\/catalog\/items\/([^/]+)\/(sale|return)$/);
  if (movement && req.method === "POST") {
    const id = decodeURIComponent(movement[1]);
    const selling = movement[2] === "sale";
    readJson(req)
      .then((body) => (selling
        ? sellItem(id, body.quantity, body.lineId)
        : returnItem(id, body.quantity, body.saleId, body.lineId)))
      .then((saved) => send(res, 200, JSON.stringify(saved), "application/json; charset=utf-8"))
      .catch((error) => {
        send(res, error.status || 400, JSON.stringify({
          error: error.message || "bad request",
          ...(Number.isFinite(error.stock) ? { stock: error.stock } : {}),
        }), "application/json; charset=utf-8");
      });
    return;
  }

  if (url.pathname === "/api/catalog/shop" && req.method === "GET") {
    send(res, 200, JSON.stringify(readShop()), "application/json; charset=utf-8");
    return;
  }
  if (url.pathname === "/api/catalog/shop" && req.method === "PUT") {
    if (!bearer(req, process.env.JWT_SECRET || "")?.sub) {
      send(res, 401, JSON.stringify({ error: "login required" }), "application/json; charset=utf-8");
      return;
    }
    readJson(req)
      .then((body) => send(res, 200, JSON.stringify(saveShop(body)), "application/json; charset=utf-8"))
      .catch((error) => send(res, error.status || 400, JSON.stringify({ error: error.message || "bad request" }), "application/json; charset=utf-8"));
    return;
  }

  if (url.pathname === "/api/auth/login" || url.pathname === "/api/auth/me") {
    handleAuth(req, res, url.pathname.slice("/api/auth".length));
    return;
  }

  if (url.pathname === "/api/catalog/items" && req.method === "GET") {
    send(res, 200, JSON.stringify({ items: readCatalog() }), "application/json; charset=utf-8");
    return;
  }

  const catalogItem = url.pathname.match(/^\/api\/catalog\/items\/([^/]+)$/);
  if ((url.pathname === "/api/catalog/items" && req.method === "POST") || (catalogItem && (req.method === "PUT" || req.method === "PATCH" || req.method === "DELETE"))) {
    if (!bearer(req, process.env.JWT_SECRET || "")?.sub) {
      send(res, 401, JSON.stringify({ error: "login required" }), "application/json; charset=utf-8");
      req.resume();
      return;
    }
    if (req.method === "DELETE") {
      try {
        send(res, 200, JSON.stringify(deleteCatalogItem(decodeURIComponent(catalogItem[1]))), "application/json; charset=utf-8");
      } catch (error) {
        send(res, error.status || 400, JSON.stringify({ error: error.message || "bad request" }), "application/json; charset=utf-8");
      }
      return;
    }
    readJson(req)
      .then((body) => (req.method === "POST"
        ? createCatalogItem(body)
        : updateCatalogItem(decodeURIComponent(catalogItem[1]), body)))
      .then((saved) => send(res, req.method === "POST" ? 201 : 200, JSON.stringify(saved), "application/json; charset=utf-8"))
      .catch((error) => send(res, error.status || 400, JSON.stringify({ error: error.message || "bad request" }), "application/json; charset=utf-8"));
    return;
  }

  if (url.pathname === "/api/pay/callback" && (req.method === "POST" || req.method === "GET")) {
    const fields = req.method === "GET"
      ? Promise.resolve(Object.fromEntries(url.searchParams))
      : readFields(req);
    fields
      .then((body) => confirmedPayment(body.razorpay_order_id || body.orderId, body.razorpay_payment_id || body.paymentId, body.razorpay_signature || body.signature))
      .then((paid) => redirect(res, "/?paid=1", paymentCookie(sealPaid(paid.paise, paid.orderId), req)))
      .catch(() => redirect(res, "/?paid=0"));
    return;
  }

  if (url.pathname === "/api/pay/result" && req.method === "GET") {
    const paid = openPaid(cookieValue(req, "vs-paid"));
    const headers = {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Set-Cookie": paymentCookie("", req),
    };
    res.writeHead(paid ? 200 : 401, headers);
    res.end(JSON.stringify(paid ? { ok: true, paise: paid.paise } : { ok: false }));
    return;
  }

  if (url.pathname === "/api/pay/order" && req.method === "POST") {
    readJson(req)
      .then((body) => createRazorpayOrder(body.lines))
      .then((order) => send(res, 200, JSON.stringify(order), "application/json; charset=utf-8"))
      .catch((error) => send(res, error.status || 502, JSON.stringify({ error: error.message || "payment failed" }), "application/json; charset=utf-8"));
    return;
  }

  if (url.pathname === "/api/pay/verify" && req.method === "POST") {
    readJson(req)
      .then((body) => {
        if (!razorpayReady()) throw payError(503, "Razorpay keys are not set");
        const orderId = String(body.orderId || "");
        const paymentId = String(body.paymentId || "");
        const issued = issuedOrders.get(orderId);
        if (!orderId || !paymentId || !issued || !paymentMatches(orderId, paymentId, body.signature)) {
          throw payError(400, "payment was not verified");
        }
        if (billPaise(body.lines).paise !== issued.paise) throw payError(409, "the bill changed before payment");
        issuedOrders.delete(orderId);
        return { ok: true, paymentId };
      })
      .then((paid) => send(res, 200, JSON.stringify(paid), "application/json; charset=utf-8"))
      .catch((error) => send(res, error.status || 400, JSON.stringify({ error: error.message || "payment was not verified" }), "application/json; charset=utf-8"));
    return;
  }

  if (url.pathname === "/api/status") {
    send(res, 200, JSON.stringify(speechStatus()), "application/json; charset=utf-8");
    return;
  }

  if (url.pathname === "/api/understand" && req.method === "POST") {
    readJson(req, 8000)
      .then((body) => understand(body.text, body.stage, body.language, body.asked, clientIp(req)))
      .then((result) => send(res, 200, JSON.stringify(result), "application/json; charset=utf-8"))
      .catch(() => send(res, 200, JSON.stringify({ text: "", source: "catalog" }), "application/json; charset=utf-8"));
    return;
  }

  if (url.pathname === "/api/transcribe" && req.method === "POST") {
    if (!process.env.WISPR_API_KEY) {
      send(res, 503, JSON.stringify({ text: "", source: "none", error: "WISPR_API_KEY not set" }), "application/json; charset=utf-8");
      return;
    }
    readJson(req)
      .then((body) => transcribeWithWispr(body.audio, body.language || body.lang))
      .then((result) => send(res, 200, JSON.stringify(result), "application/json; charset=utf-8"))
      .catch((error) => {
        console.error(error);
        send(res, 502, JSON.stringify({ text: "", source: "wispr", error: "transcribe failed" }), "application/json; charset=utf-8");
      });
    return;
  }

  if (url.pathname === "/api/speak" && req.method === "POST") {
    if (!budget.takeSpeech(clientIp(req))) {
      console.info("speech budget: browser voice");
      send(res, 429, "speech budget", "text/plain; charset=utf-8");
      req.resume();
      return;
    }
    readJson(req)
      .then((body) => synthesize(String(body.text || "").slice(0, 500), body.lang))
      .then((audio) => send(res, 200, audio, "audio/mpeg"))
      .catch((error) => {
        console.error(error);
        send(res, 503, "speech unavailable", "text/plain; charset=utf-8");
      });
    return;
  }

  const requested = url.pathname === "/" ? "/index.html" : url.pathname;
  let filePath = path.normalize(path.join(publicDir, requested));
  if (!filePath.startsWith(publicDir)) {
    send(res, 403, "Forbidden", "text/plain; charset=utf-8");
    return;
  }
  try {
    if (fs.statSync(filePath).isDirectory()) filePath = path.join(filePath, "index.html");
  } catch {
    /* missing files fall through to the 404 below */
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      send(res, 404, "Not found", "text/plain; charset=utf-8");
      return;
    }
    const ext = path.extname(filePath);
    send(res, 200, data, types[ext] || "application/octet-stream");
  });
});

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  server.listen(port, "0.0.0.0", () => {
    console.log(`Aisle voice listening on ${port}`);
  });
}

export { server };
