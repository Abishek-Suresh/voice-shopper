import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "voice-shopper-admin-"));
process.env.CATALOG_FILE = path.join(dir, "catalog.json");
process.env.OWNERS_FILE = path.join(dir, "owners.json");
process.env.JWT_SECRET = "test-secret";
process.env.ADMIN_USER = "owner";
process.env.ADMIN_PASSWORD = "aisle-owner";
process.env.CATALOG_CACHE_MS = "0";
process.env.BUDGET_PATH = path.join(dir, "budget.json");

const { createCatalogServer } = await import("./catalog/server.js");
const { createAuthServer } = await import("./auth/server.js");

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
}

let shopCookie = "";

function request(port, urlPath, { method = "GET", body, token } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: "127.0.0.1",
      port,
      path: urlPath,
      method,
      headers: {
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(shopCookie ? { Cookie: shopCookie } : {}),
      },
    }, (res) => {
      const chunks = [];
      const setCookie = res.headers["set-cookie"];
      const rows = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
      for (const row of rows) {
        const pair = String(row).split(";")[0];
        if (pair.startsWith("vs-shop=")) shopCookie = pair;
      }
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        let parsed = raw;
        try { parsed = JSON.parse(raw || "{}"); } catch { /* html */ }
        resolve({ status: res.statusCode, body: parsed, raw });
      });
    });
    req.on("error", reject);
    req.end(body ? JSON.stringify(body) : undefined);
  });
}

const catalogA = createCatalogServer();
const catalogB = createCatalogServer();
const auth = createAuthServer();
const portA = await listen(catalogA);
const portB = await listen(catalogB);
const authPort = await listen(auth);
process.env.CATALOG_UPSTREAMS = `http://127.0.0.1:${portA},http://127.0.0.1:${portB}`;
process.env.AUTH_UPSTREAMS = `http://127.0.0.1:${authPort}`;
process.env.SHOPPER_UPSTREAMS = "http://127.0.0.1:9";
const { createGateway } = await import("./gateway/server.js");
const gateway = createGateway();
const gatewayPort = await listen(gateway);

const denied = await request(gatewayPort, "/api/catalog/items", {
  method: "POST",
  body: { name: "Jaggery" },
});
assert.equal(denied.status, 401);

const login = await request(gatewayPort, "/api/auth/login", {
  method: "POST",
  body: { username: "owner", password: "aisle-owner" },
});
assert.equal(login.status, 200);
assert.ok(login.body.token);

const created = await request(gatewayPort, "/api/catalog/items", {
  method: "POST",
  token: login.body.token,
  body: { name: "Jaggery", section: "Staples", aisle: "6", price: 90, unit: "kg", stock: 12, aliases: "jaggery, vellam" },
});
assert.equal(created.status, 201);
assert.equal(created.body.id, "jaggery");

const edited = await request(gatewayPort, "/api/catalog/items/jaggery", {
  method: "PUT",
  token: login.body.token,
  body: { name: "Jaggery", section: "Staples", aisle: "6", price: 90, unit: "kg", stock: 4, aliases: "jaggery, vellam" },
});
assert.equal(edited.status, 200);
assert.equal(edited.body.stock, 4);

await new Promise((resolve) => catalogA.close(resolve));
let live = null;
for (let attempt = 0; attempt < 6; attempt += 1) {
  live = await request(gatewayPort, "/api/catalog/items");
  if (live.status === 200 && live.body.items.some((item) => item.id === "jaggery" && item.stock === 4)) break;
}
assert.equal(live.status, 200);
assert.ok(live.body.items.some((item) => item.id === "jaggery" && item.stock === 4));

const removed = await request(gatewayPort, "/api/catalog/items/jaggery", {
  method: "DELETE",
  token: login.body.token,
});
assert.equal(removed.status, 200);
const after = await request(gatewayPort, "/api/catalog/items");
assert.equal(after.body.items.some((item) => item.id === "jaggery"), false);

const parent = await request(gatewayPort, "/api/catalog/items", {
  method: "POST",
  token: login.body.token,
  body: { name: "Kefir", section: "Dairy", aisle: "4", price: "", stock: "" },
});
assert.equal(parent.status, 201);
const brand = await request(gatewayPort, "/api/catalog/items", {
  method: "POST",
  token: login.body.token,
  body: { name: "Milky Mist", parentId: parent.body.id, price: "", stock: "" },
});
assert.equal(brand.status, 201);
const variant = await request(gatewayPort, "/api/catalog/items", {
  method: "POST",
  token: login.body.token,
  body: { name: "Milky Mist plain", parentId: brand.body.id, variant: "plain", price: 40, stock: 3 },
});
assert.equal(variant.status, 201);
const dropped = await request(gatewayPort, `/api/catalog/items/${parent.body.id}`, {
  method: "DELETE",
  token: login.body.token,
});
assert.equal(dropped.status, 200);
assert.ok(dropped.body.removed.includes(variant.body.id));
const cleared = await request(gatewayPort, "/api/catalog/items");
assert.equal(cleared.body.items.some((item) => item.id === parent.body.id || item.id === brand.body.id || item.id === variant.body.id), false);

const sold = await request(gatewayPort, "/api/catalog/items/onion/sale", {
  method: "POST",
  body: { quantity: 2, lineId: "onion-line-1" },
});
assert.equal(sold.status, 200);
assert.equal(sold.body.stock, 28);
assert.ok(sold.body.saleId);
const replay = await request(gatewayPort, "/api/catalog/items/onion/sale", {
  method: "POST",
  body: { quantity: 2, lineId: "onion-line-1" },
});
assert.equal(replay.status, 200);
assert.equal(replay.body.stock, 28);
const tooMuch = await request(gatewayPort, "/api/catalog/items/onion/sale", {
  method: "POST",
  body: { quantity: 29, lineId: "onion-line-2" },
});
assert.equal(tooMuch.status, 409);
assert.equal(tooMuch.body.stock, 28);
const bare = await request(gatewayPort, "/api/catalog/items/onion/return", {
  method: "POST",
  body: { quantity: 2 },
});
assert.equal(bare.status, 400);
const partial = await request(gatewayPort, "/api/catalog/items/onion/return", {
  method: "POST",
  body: { quantity: 1, saleId: sold.body.saleId, lineId: "onion-line-1" },
});
assert.equal(partial.status, 200);
assert.equal(partial.body.stock, 29);
const returned = await request(gatewayPort, "/api/catalog/items/onion/return", {
  method: "POST",
  body: { quantity: 1, saleId: sold.body.saleId, lineId: "onion-line-1b" },
});
assert.equal(returned.status, 200);
assert.equal(returned.body.stock, 30);
const returnedAgain = await request(gatewayPort, "/api/catalog/items/onion/return", {
  method: "POST",
  body: { quantity: 1, saleId: sold.body.saleId, lineId: "onion-line-1b" },
});
assert.equal(returnedAgain.status, 200);
assert.equal(returnedAgain.body.stock, 30);
const huge = await request(gatewayPort, "/api/catalog/items/onion/sale", {
  method: "POST",
  body: { quantity: 5000, lineId: "onion-huge" },
});
assert.equal(huge.status, 400);
const onionNow = await request(gatewayPort, "/api/catalog/items");
assert.equal(onionNow.body.items.find((item) => item.id === "onion").stock, 30);

const raced = await request(gatewayPort, "/api/catalog/items", {
  method: "POST",
  token: login.body.token,
  body: { name: "Race gourd", section: "Vegetables", aisle: "1", price: 10, unit: "kg", stock: 1 },
});
assert.equal(raced.status, 201);
const pair = await Promise.all([
  request(gatewayPort, `/api/catalog/items/${raced.body.id}/sale`, { method: "POST", body: { quantity: 1, lineId: "race-a" } }),
  request(gatewayPort, `/api/catalog/items/${raced.body.id}/sale`, { method: "POST", body: { quantity: 1, lineId: "race-b" } }),
]);
assert.equal(pair.filter((result) => result.status === 200).length, 1);
assert.equal(pair.filter((result) => result.status === 409).length, 1);
const racedNow = await request(gatewayPort, "/api/catalog/items");
assert.equal(racedNow.body.items.find((item) => item.id === raced.body.id).stock, 0);
const winner = pair.find((result) => result.status === 200);
await request(gatewayPort, `/api/catalog/items/${raced.body.id}/return`, {
  method: "POST",
  body: { quantity: 1, saleId: winner.body.saleId, lineId: winner.body.saleId },
});
const droppedRace = await request(gatewayPort, `/api/catalog/items/${raced.body.id}`, {
  method: "DELETE",
  token: login.body.token,
});
assert.equal(droppedRace.status, 200);

const shopOpen = await request(gatewayPort, "/api/catalog/shop");
assert.equal(shopOpen.status, 200);
assert.equal(shopOpen.body.upiId, "");
const shopDenied = await request(gatewayPort, "/api/catalog/shop", {
  method: "PUT",
  body: { upiId: "shop@okaxis" },
});
assert.equal(shopDenied.status, 401);
const shopBad = await request(gatewayPort, "/api/catalog/shop", {
  method: "PUT",
  token: login.body.token,
  body: { upiId: "not an upi id" },
});
assert.equal(shopBad.status, 400);
const shopSaved = await request(gatewayPort, "/api/catalog/shop", {
  method: "PUT",
  token: login.body.token,
  body: { upiId: "shop@okaxis", payee: "Voice shopper" },
});
assert.equal(shopSaved.status, 200);
assert.equal(shopSaved.body.upiId, "shop@okaxis");
const held = await request(gatewayPort, "/api/catalog/items", {
  method: "POST",
  token: login.body.token,
  body: { name: "Held gourd", section: "Vegetables", aisle: "1", price: 10, unit: "kg", stock: 1 },
});
assert.equal(held.status, 201);
const heldSale = await request(gatewayPort, `/api/catalog/items/${held.body.id}/sale`, {
  method: "POST",
  body: { quantity: 1, lineId: "held-line" },
});
assert.equal(heldSale.status, 200);
const shopNow = await request(gatewayPort, "/api/catalog/shop");
assert.equal(shopNow.body.upiId, "shop@okaxis");
await request(gatewayPort, `/api/catalog/items/${held.body.id}`, { method: "DELETE", token: login.body.token });
const shopCleared = await request(gatewayPort, "/api/catalog/shop", {
  method: "PUT",
  token: login.body.token,
  body: { upiId: "" },
});
assert.equal(shopCleared.status, 200);
assert.equal(shopCleared.body.upiId, "");
process.env.SHOP_UPI_ID = "shop@yapl";
process.env.SHOP_PAYEE = "Voice shopper";
const fromEnv = await request(gatewayPort, "/api/catalog/shop");
assert.equal(fromEnv.body.upiId, "shop@yapl");
assert.equal(fromEnv.body.payee, "Voice shopper");
delete process.env.SHOP_UPI_ID;
delete process.env.SHOP_PAYEE;

const page = await request(gatewayPort, "/admin/");
assert.equal(page.status, 200);
assert.match(page.raw, /Welcome back/);
assert.match(page.raw, />Login</);
assert.match(page.raw, /Shop UPI/);

await new Promise((resolve) => gateway.close(resolve));
await new Promise((resolve) => catalogB.close(resolve));
await new Promise((resolve) => auth.close(resolve));
fs.rmSync(dir, { recursive: true, force: true });
console.log("admin catalog checks passed");
