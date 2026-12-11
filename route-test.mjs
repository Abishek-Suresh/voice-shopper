import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const budgetPath = path.join(os.tmpdir(), `voice-shopper-routes-${process.pid}.json`);
process.env.USE_GEMINI = "0";
process.env.USE_GROK = "0";
process.env.WISPR_API_KEY = "";
process.env.GEMINI_DAILY_CAP = "16";
process.env.SPEAK_IP_BURST = "1";
process.env.BUDGET_PATH = budgetPath;

const { server } = await import("./server.js");

const port = await new Promise((resolve) => {
  server.listen(0, "127.0.0.1", () => resolve(server.address().port));
});

async function call(pathname, body) {
  const response = await fetch(`http://127.0.0.1:${port}${pathname}`, body
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    : undefined);
  const text = await response.text();
  return { status: response.status, text };
}

const status = await call("/api/status");
assert.equal(status.status, 200);
const reported = JSON.parse(status.text);
assert.equal(reported.budget.gemini.cap, 16);
assert.equal(reported.budget.gemini.used, 0);

const understood = await call("/api/understand", { text: "onion" });
assert.equal(understood.status, 200);
assert.match(understood.text, /"source":"catalog"/);

const firstSpeech = await call("/api/speak", { text: "onion", lang: "en" });
assert.ok(firstSpeech.status === 200 || firstSpeech.status === 503);
const secondSpeech = await call("/api/speak", { text: "onion", lang: "en" });
assert.equal(secondSpeech.status, 429);

await new Promise((resolve) => server.close(resolve));
fs.rmSync(budgetPath, { force: true });
console.log("route checks passed");
