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

function speechStatus() {
  const grok = Boolean(process.env.XAI_API_KEY);
  const wispr = Boolean(process.env.WISPR_API_KEY);
  return {
    provider: grok ? "grok" : "local",
    wispr,
    sarvam: Boolean(process.env.SARVAM_API_KEY),
    grok,
    message: wispr ? "Wispr Flow ready" : grok ? "Grok ready" : "Wispr: key not set",
  };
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

async function understand(text, stage, language, asked) {
  const key = process.env.XAI_API_KEY;
  const heard = String(text || "").trim().slice(0, 400);
  if (!key || !heard) return { text: heard, source: "catalog", language: "" };
  const situation = String(asked || "").trim().slice(0, 240) || "The shopper just started and may name one or more items.";
  try {
  const response = await fetch("https://api.x.ai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.GROK_MODEL || "grok-4.7",
      temperature: 0,
      max_tokens: 40,
      reasoning_effort: "low",
      messages: [
        {
          role: "system",
          content: `You understand a supermarket shopper. Chrome speech-to-text often destroys Tamil and Hindi into English gibberish. Recover the meaning from the situation, not from exact spelling. Examples of the same bill yes, even when mangled: billil serthudunga, billil sethudunga, serkavum, bilseyarthi, bill la add. Do not explain. Do not repeat their wording.\nSituation: ${situation}\nReply with one line only. A yes-or-no situation must be exactly yes or no. A quantity must be a number and a unit. A product must be a catalog alias in the shopper's language. A kind must be standard, toned, slim, country, or bangalore. Hindi speech stays in Hindi aliases. Language hint: ${language || "unknown"}.\nCatalog:\n${catalogBrief()}`,
        },
        { role: "user", content: heard },
      ],
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    console.error("grok status", response.status);
    return { text: heard, source: "catalog", language: "" };
  }
  const data = await response.json();
  const line = String(data.choices?.[0]?.message?.content || "")
    .trim()
    .split("\n")[0]
    .replace(/^["']|["']$/g, "")
    .slice(0, 80);
  if (!line) return { text: heard, source: "catalog", language: "" };
  const replyLanguage = /\b(doodh|papita|tamatar|pyaaz|chawal)\b/i.test(line) ? "hi" : "";
  return { text: line, source: "grok", language: replyLanguage };
} catch (error) {
  console.error("grok", error.name || "error", error.message || "", error.cause?.code || error.cause?.message || "");
  return { text: heard, source: "catalog", language: "" };
  }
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

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString() || "{}"));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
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
    readJson(req)
      .then((body) => understand(body.text, body.stage, body.language, body.asked))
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
