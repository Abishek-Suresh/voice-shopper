import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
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
process.env.RAZORPAY_KEY_ID = "";
process.env.RAZORPAY_KEY_SECRET = "";
const ownersPath = path.join(os.tmpdir(), `voice-shopper-owners-${process.pid}.json`);
const catalogPath = path.join(os.tmpdir(), `voice-shopper-catalog-${process.pid}.json`);
process.env.OWNERS_FILE = ownersPath;
process.env.CATALOG_FILE = catalogPath;
process.env.JWT_SECRET = "test-secret";
process.env.ADMIN_USER = "owner";
process.env.ADMIN_PASSWORD = "aisle-owner";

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
assert.equal(reported.budget, undefined);
assert.equal(reported.gemini, false);
assert.equal(reported.razorpay, false);
const bareSale = await call("/api/catalog/items/onion/sale", { quantity: 1, lineId: "no-cookie" });
assert.equal(bareSale.status, 401);

const emptyBill = await call("/api/pay/order", {});
assert.equal(emptyBill.status, 400);
const unpaid = await call("/api/pay/order", { lines: [{ id: "onion", amount: 1 }] });
assert.equal(unpaid.status, 503);

process.env.RAZORPAY_KEY_ID = "rzp_test_demo";
process.env.RAZORPAY_KEY_SECRET = "test-secret";
const forged = await call("/api/pay/verify", { orderId: "order_1", paymentId: "pay_1", signature: "nope" });
assert.equal(forged.status, 400);
const signature = createHmac("sha256", "test-secret").update("order_1|pay_1").digest("hex");
const unbound = await call("/api/pay/verify", {
  orderId: "order_1",
  paymentId: "pay_1",
  signature,
  lines: [{ id: "onion", amount: 1 }],
});
assert.equal(unbound.status, 400);
const callback = await fetch(`http://127.0.0.1:${port}/api/pay/callback`, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: "razorpay_order_id=order_1&razorpay_payment_id=pay_1&razorpay_signature=nope",
  redirect: "manual",
});
assert.equal(callback.status, 302);
assert.match(callback.headers.get("location") || "", /paid=0/);
const unpaidResult = await call("/api/pay/result");
assert.equal(unpaidResult.status, 401);
process.env.RAZORPAY_KEY_ID = "";
process.env.RAZORPAY_KEY_SECRET = "";

const understood = await call("/api/understand", { text: "onion" });
assert.equal(understood.status, 200);
assert.match(understood.text, /"source":"catalog"/);

const firstSpeech = await call("/api/speak", { text: "onion", lang: "en" });
assert.ok(firstSpeech.status === 200 || firstSpeech.status === 503);
const secondSpeech = await call("/api/speak", { text: "onion", lang: "en" });
assert.equal(secondSpeech.status, 429);

const desk = await call("/admin/");
assert.equal(desk.status, 200);
assert.match(desk.text, /password/i);
const denied = await call("/api/auth/login", { username: "owner", password: "nope" });
assert.equal(denied.status, 401);
const login = await call("/api/auth/login", { username: "owner", password: "aisle-owner" });
assert.equal(login.status, 200);
const token = JSON.parse(login.text).token;
const me = await fetch(`http://127.0.0.1:${port}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
assert.equal(me.status, 200);
const created = await fetch(`http://127.0.0.1:${port}/api/catalog/items`, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ name: "Probe gourd", price: 10, stock: 2, unit: "piece", aisle: "9" }),
});
assert.equal(created.status, 201);
const createdBody = await created.json();
const removed = await fetch(`http://127.0.0.1:${port}/api/catalog/items/${createdBody.id}`, {
  method: "DELETE",
  headers: { Authorization: `Bearer ${token}` },
});
assert.equal(removed.status, 200);

await new Promise((resolve) => server.close(resolve));
fs.rmSync(budgetPath, { force: true });
fs.rmSync(ownersPath, { force: true });
fs.rmSync(catalogPath, { force: true });
console.log("route checks passed");
