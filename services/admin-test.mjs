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

const { createCatalogServer } = await import("./catalog/server.js");
const { createAuthServer } = await import("./auth/server.js");

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server.address().port));
  });
}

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
      },
    }, (res) => {
      const chunks = [];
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
  body: { name: "Curd", section: "Dairy", aisle: "4", price: "", stock: "" },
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

const page = await request(gatewayPort, "/admin/");
assert.equal(page.status, 200);
assert.match(page.raw, /Owner login/);

await new Promise((resolve) => gateway.close(resolve));
await new Promise((resolve) => catalogB.close(resolve));
await new Promise((resolve) => auth.close(resolve));
fs.rmSync(dir, { recursive: true, force: true });
console.log("admin catalog checks passed");
