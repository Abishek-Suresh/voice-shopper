import dns from "node:dns";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { catalog } from "./public/catalog.js";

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

function turnstileEnabled() {
  return Boolean(process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY);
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
    turnstile: turnstileEnabled(),
    turnstileSiteKey: turnstileEnabled() ? process.env.TURNSTILE_SITE_KEY : "",
    message,
  };
}

function clientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return forwarded || req.socket?.remoteAddress || "";
}

const GEMINI_DAILY_CAP = Number(process.env.GEMINI_DAILY_CAP || 16);
const GROK_DAILY_CAP = Number(process.env.GROK_DAILY_CAP || 40);
const ASSIST_IP_BURST = Number(process.env.ASSIST_IP_BURST || 8);
const ASSIST_IP_DAILY = Number(process.env.ASSIST_IP_DAILY || 24);
const llmBudget = { day: "", gemini: 0, grok: 0, ips: new Map() };

function llmBudgetToday() {
  const day = new Date().toISOString().slice(0, 10);
  if (llmBudget.day !== day) {
    llmBudget.day = day;
    llmBudget.gemini = 0;
    llmBudget.grok = 0;
    llmBudget.ips.clear();
  }
  return llmBudget;
}

function assistBucket(ip) {
  const state = llmBudgetToday();
  let bucket = state.ips.get(ip);
  if (!bucket) {
    bucket = { stamps: [], day: 0 };
    state.ips.set(ip, bucket);
  }
  const now = Date.now();
  bucket.stamps = bucket.stamps.filter((stamp) => now - stamp < 10 * 60 * 1000);
  return bucket;
}

function takeAssistSlot(ip) {
  const bucket = assistBucket(ip);
  if (bucket.stamps.length >= ASSIST_IP_BURST || bucket.day >= ASSIST_IP_DAILY) return false;
  bucket.stamps.push(Date.now());
  bucket.day += 1;
  return true;
}

function takeProviderCall(provider, cap) {
  const state = llmBudgetToday();
  if (state[provider] >= cap) return false;
  state[provider] += 1;
  return true;
}

async function verifyTurnstile(token, ip) {
  const body = new URLSearchParams();
  body.set("secret", process.env.TURNSTILE_SECRET_KEY);
  body.set("response", token);
  if (ip) body.set("remoteip", ip);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = await response.json();
  if (data.success !== true) console.error("turnstile rejected");
}

function withTurnstile(req, res, next) {
  next();
  if (!turnstileEnabled()) return;
  const token = String(req.headers["cf-turnstile-response"] || "").trim().slice(0, 2048);
  if (!token) return;
  verifyTurnstile(token, clientIp(req)).catch((error) => {
    console.error("turnstile", error.message || error);
  });
}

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
    "- help → help",
    "- bill → what is on my bill",
    "- pay → pay with upi",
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
  if (!takeAssistSlot(ip || "unknown")) {
    return { text: "", source: "catalog", language: "" };
  }
  const situation = String(asked || "").trim().slice(0, 240)
    || "The shopper just started and may name one or more items.";
  const stageHint = String(stage || "find");

  // Prefer Gemini when a key is present; fall back to Grok.
  if (geminiEnabled() && takeProviderCall("gemini", GEMINI_DAILY_CAP)) {
    try {
      const gemini = await understandWithGemini(heard, stageHint, language, situation);
      if (gemini?.text) return gemini;
    } catch (error) {
      console.error("gemini", error.message || error);
    }
  }
  if (grokEnabled() && takeProviderCall("grok", GROK_DAILY_CAP)) {
    try {
      const grok = await understandWithGrok(heard, stageHint, language, situation);
      if (grok?.text) return grok;
    } catch (error) {
      console.error("grok", error.message || error);
    }
  }
  return { text: "", source: "catalog", language: "" };
}

function neuralVoice(lang) {
  if (lang === "hi") return "hi-IN-SwaraNeural";
  if (lang === "ta") return "ta-IN-PallaviNeural";
  if (lang === "ml") return "ml-IN-SobhanaNeural";
  if (lang === "en") return "en-IN-NeerjaNeural";
  return "";
}

function neuralVoiceFallback(lang) {
  if (lang === "ml") return "ml-IN-MidhunNeural";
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

function readJson(req, maxBytes = 1_000_000) {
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
      try {
        settled = true;
        resolve(JSON.parse(Buffer.concat(chunks).toString() || "{}"));
      } catch (error) {
        fail(error);
      }
    });
    req.on("error", fail);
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
  if (url.pathname === "/api/status") {
    send(res, 200, JSON.stringify(speechStatus()), "application/json; charset=utf-8");
    return;
  }

  if (url.pathname === "/api/understand" && req.method === "POST") {
    withTurnstile(req, res, () => {
      readJson(req, 8000)
        .then((body) => understand(body.text, body.stage, body.language, body.asked, clientIp(req)))
        .then((result) => send(res, 200, JSON.stringify(result), "application/json; charset=utf-8"))
        .catch(() => send(res, 200, JSON.stringify({ text: "", source: "catalog" }), "application/json; charset=utf-8"));
    });
    return;
  }

  if (url.pathname === "/api/transcribe" && req.method === "POST") {
    withTurnstile(req, res, () => {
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
    });
    return;
  }

  if (url.pathname === "/api/speak" && req.method === "POST") {
    withTurnstile(req, res, () => {
      readJson(req)
        .then((body) => synthesize(String(body.text || "").slice(0, 500), body.lang))
        .then((audio) => send(res, 200, audio, "audio/mpeg"))
        .catch((error) => {
          console.error(error);
          send(res, 503, "speech unavailable", "text/plain; charset=utf-8");
        });
    });
    return;
  }

  const requested = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.normalize(path.join(publicDir, requested));
  if (!filePath.startsWith(publicDir)) {
    send(res, 403, "Forbidden", "text/plain; charset=utf-8");
    return;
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

server.listen(port, "0.0.0.0", () => {
  console.log(`Aisle voice listening on ${port}`);
});
