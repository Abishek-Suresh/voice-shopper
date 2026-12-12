import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { catalog as seed } from "../../public/catalog.js";
import { bearer } from "../lib/jwt.js";
import { readJson, writeJson } from "../lib/json-store.js";
import { readBook as readPgBook, usingDatabase, writeBook as writePgBook } from "../lib/pg-store.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../..");
const instance = process.env.INSTANCE || "catalog";
let cache = null;
let cacheAt = 0;
let cacheMtime = 0;
let cacheFile = "";

function catalogFile() {
  return process.env.CATALOG_FILE || path.join(root, "data", "catalog.json");
}

function cacheWindow() {
  return Number(process.env.CATALOG_CACHE_MS ?? 2000);
}

function readBook() {
  const saved = readJson(catalogFile(), null);
  let items;
  if (Array.isArray(saved?.items) && saved.items.length) items = saved.items;
  else if (cache?.length && catalogFile() === cacheFile) items = cache.map((item) => ({ ...item }));
  else items = seed.map((item) => ({ ...item }));
  const sales = Array.isArray(saved?.sales) ? saved.sales : [];
  return { items, sales, shop: shopRecord(saved?.shop) };
}

function remember(items) {
  cache = items;
  cacheAt = Date.now();
  try {
    cacheMtime = fs.statSync(catalogFile()).mtimeMs;
    cacheFile = catalogFile();
  } catch {
    cacheMtime = 0;
  }
}

function load() {
  const file = catalogFile();
  let mtime = 0;
  try {
    mtime = fs.statSync(file).mtimeMs;
  } catch {
    mtime = 0;
  }
  if (cache && file === cacheFile && mtime === cacheMtime && Date.now() - cacheAt < cacheWindow()) return cache;
  const book = readBook();
  if (!mtime) writeJson(file, { items: book.items, sales: book.sales, shop: book.shop });
  remember(book.items);
  return book.items;
}

function writeBook(book) {
  const closed = book.sales.filter((sale) => sale.open <= 0).slice(-200);
  const open = book.sales.filter((sale) => sale.open > 0);
  writeJson(catalogFile(), { items: book.items, sales: [...open, ...closed], shop: shopRecord(book.shop) });
  remember(book.items);
}

function fileWithBook(change) {
  const file = catalogFile();
  const lock = `${file}.lock`;
  const started = Date.now();
  let fd;
  while (true) {
    try {
      fd = fs.openSync(lock, "wx");
      break;
    } catch (error) {
      if (error.code !== "EEXIST" || Date.now() - started > 2000) throw error;
      try {
        if (Date.now() - fs.statSync(lock).mtimeMs > 5000) fs.unlinkSync(lock);
      } catch {
        /* the other writer released it */
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  }
  try {
    const book = readBook();
    const next = change(book);
    writeBook(next);
    return next;
  } finally {
    fs.closeSync(fd);
    fs.unlinkSync(lock);
  }
}

async function withBook(change) {
  if (!usingDatabase()) return fileWithBook(change);
  const saved = await readPgBook();
  const book = saved || {
    items: seed.map((item) => ({ ...item })),
    sales: [],
    shop: shopRecord(null),
  };
  const next = change(book);
  const closed = next.sales.filter((sale) => sale.open <= 0).slice(-200);
  const open = next.sales.filter((sale) => sale.open > 0);
  next.sales = [...open, ...closed];
  next.shop = shopRecord(next.shop);
  await writePgBook(next);
  return next;
}

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 100_000) {
        reject(new Error("too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function optionalNumber(value, current) {
  if (value === undefined) return Number.isFinite(current) ? current : null;
  if (value === "" || value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function slug(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
}

function normalize(body, current) {
  const name = String(body.name ?? current?.name ?? "").trim();
  if (!name) {
    const error = new Error("name required");
    error.status = 400;
    throw error;
  }
  const aliases = Array.isArray(body.aliases)
    ? body.aliases
    : String(body.aliases ?? current?.aliases?.join(", ") ?? "")
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
  const price = optionalNumber(body.price, current?.price);
  const stock = optionalNumber(body.stock, current?.stock);
  return {
    id: String(body.id || current?.id || slug(name)),
    parentId: body.parentId === "" ? null : (body.parentId ?? current?.parentId ?? null),
    name,
    aliases: aliases.length ? aliases : [name.toLowerCase()],
    variant: body.variant === "" ? null : (body.variant ?? current?.variant ?? null),
    section: String(body.section ?? current?.section ?? "General"),
    aisle: String(body.aisle ?? current?.aisle ?? ""),
    side: String(body.side ?? current?.side ?? ""),
    position: String(body.position ?? current?.position ?? ""),
    price: Number.isFinite(price) ? price : null,
    unit: String(body.unit ?? current?.unit ?? "piece"),
    byWeight: body.byWeight == null ? Boolean(current?.byWeight) : Boolean(body.byWeight),
    stock: Number.isFinite(stock) ? stock : null,
    category: String(body.category ?? current?.category ?? ""),
    bay: optionalNumber(body.bay, current?.bay),
  };
}

export async function readCatalog() {
  if (usingDatabase()) {
    const saved = await readPgBook();
    if (saved?.items?.length) return saved.items.map((item) => ({ ...item }));
    const seeded = await withBook((book) => book);
    return seeded.items.map((item) => ({ ...item }));
  }
  return load().map((item) => ({ ...item }));
}

export async function createCatalogItem(body) {
  const item = normalize(body);
  await withCatalog((items) => {
    if (items.some((row) => row.id === item.id)) throw fail(409, "id already exists");
    items.push(item);
    return items;
  });
  return item;
}

export async function updateCatalogItem(id, body) {
  let saved = null;
  await withCatalog((items) => {
    const index = items.findIndex((row) => row.id === id);
    if (index < 0) throw fail(404, "not found");
    items[index] = normalize({ ...body, id: items[index].id }, items[index]);
    saved = items[index];
    return items;
  });
  return saved;
}

export async function deleteCatalogItem(id) {
  let removed = null;
  await withCatalog((items) => {
    if (!items.some((row) => row.id === id)) throw fail(404, "not found");
    const drop = new Set([id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const row of items) {
        if (row.parentId && drop.has(row.parentId) && !drop.has(row.id)) {
          drop.add(row.id);
          grew = true;
        }
      }
    }
    removed = [...drop];
    return items.filter((row) => !drop.has(row.id));
  });
  return { deleted: id, removed };
}

async function withCatalog(change) {
  const book = await withBook((current) => {
    current.items = change(current.items);
    return current;
  });
  return book.items;
}

function roundQty(value) {
  return Math.round(Number(value) * 1000) / 1000;
}

function fail(status, message, stock) {
  const error = new Error(message);
  error.status = status;
  if (Number.isFinite(stock)) error.stock = stock;
  return error;
}

function quantityOf(body) {
  const quantity = roundQty(body?.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 30) throw fail(400, "quantity required");
  return quantity;
}

function sellableRow(book, id) {
  const index = book.items.findIndex((row) => row.id === id);
  if (index < 0) throw fail(404, "not found");
  const item = book.items[index];
  if (item.price == null || !Number.isFinite(Number(item.stock))) throw fail(400, "not sellable");
  return { index, item };
}

export async function sellItem(id, quantity, lineId, sessionId = "") {
  const qty = quantityOf({ quantity });
  const key = String(lineId || "");
  const shopper = String(sessionId || "");
  let result = null;
  await withBook((book) => {
    const { index, item } = sellableRow(book, id);
    if (key) {
      const existing = book.sales.find((sale) => sale.lineId === key);
      if (existing) {
        if (existing.sessionId && existing.sessionId !== shopper) throw fail(403, "sale required");
        result = { id: item.id, stock: Number(item.stock), quantity: existing.quantity, saleId: existing.id };
        return book;
      }
    }
    const next = roundQty(Number(item.stock) - qty);
    if (next < 0) throw fail(409, "not enough stock", Number(item.stock));
    book.items[index] = { ...item, stock: next };
    const saleId = randomUUID();
    book.sales.push({ id: saleId, itemId: id, lineId: key, quantity: qty, open: qty, returns: [], sessionId: shopper });
    result = { id, stock: next, quantity: qty, saleId };
    return book;
  });
  return result;
}

export async function returnItem(id, quantity, saleId, lineId, sessionId = "") {
  const qty = quantityOf({ quantity });
  const key = String(lineId || "");
  const shopper = String(sessionId || "");
  if (!saleId || !key) throw fail(400, "sale required");
  let result = null;
  await withBook((book) => {
    const { index, item } = sellableRow(book, id);
    const sale = book.sales.find((row) => row.id === saleId && row.itemId === id);
    if (!sale) throw fail(409, "nothing to return", Number(item.stock));
    if (sale.sessionId && sale.sessionId !== shopper) throw fail(403, "nothing to return", Number(item.stock));
    sale.returns = Array.isArray(sale.returns) ? sale.returns : [];
    if (sale.returns.includes(key)) {
      result = { id: item.id, stock: Number(item.stock), quantity: qty, saleId };
      return book;
    }
    if (roundQty(sale.open) + 1e-9 < qty) throw fail(409, "nothing to return", Number(item.stock));
    sale.open = roundQty(sale.open - qty);
    sale.returns.push(key);
    const next = roundQty(Number(item.stock) + qty);
    book.items[index] = { ...item, stock: next };
    result = { id, stock: next, quantity: qty, saleId };
    return book;
  });
  return result;
}

const UPI_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,255}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

function shopRecord(value) {
  return {
    upiId: String(value?.upiId || "").trim(),
    payee: String(value?.payee || "").trim().slice(0, 40),
  };
}

export async function readShop() {
  const saved = shopRecord(usingDatabase() ? (await readPgBook())?.shop : readBook().shop);
  if (saved.upiId) return saved;
  const upiId = String(process.env.SHOP_UPI_ID || "").trim();
  if (!upiId || !UPI_ID.test(upiId)) return saved;
  return {
    upiId,
    payee: String(process.env.SHOP_PAYEE || "").trim().slice(0, 40),
  };
}

export async function saveShop(body) {
  const shop = shopRecord(body);
  if (shop.upiId && !UPI_ID.test(shop.upiId)) throw fail(400, "UPI ID should look like shop@bank");
  let saved = null;
  await withBook((book) => {
    book.shop = shop;
    saved = shopRecord(book.shop);
    return book;
  });
  return saved;
}

function requireOwner(req, res) {
  const secret = process.env.JWT_SECRET || "";
  if (!secret) {
    send(res, 503, { error: "JWT_SECRET is not set" });
    return null;
  }
  const owner = bearer(req, secret);
  if (owner?.role !== "owner" || !owner.sub) {
    send(res, 401, { error: "login required" });
    return null;
  }
  return owner;
}

function shopSession(req) {
  const value = String(req.headers["x-shop-session"] || "");
  return /^[a-f0-9]{32}$/.test(value) ? value : "";
}

export function createCatalogServer() {
  return http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname === "/health") {
      send(res, 200, { ok: true, role: "catalog", instance, store: usingDatabase() ? "postgres" : "file" });
      return;
    }
    if (url.pathname === "/shop" && req.method === "GET") {
      readShop().then((shop) => send(res, 200, shop)).catch((error) => send(res, 500, { error: error.message }));
      return;
    }
    if (url.pathname === "/shop" && req.method === "PUT") {
      if (!requireOwner(req, res)) return;
      readBody(req).then((body) => saveShop(body)).then((shop) => send(res, 200, shop))
        .catch((error) => send(res, error.status || 400, { error: error.message || "bad request" }));
      return;
    }
    if (url.pathname === "/items" && req.method === "GET") {
      readCatalog().then((items) => send(res, 200, { items, instance })).catch((error) => send(res, 500, { error: error.message }));
      return;
    }
    const one = url.pathname.match(/^\/items\/([^/]+)$/);
    if (one && req.method === "GET") {
      readCatalog().then((items) => {
        const item = items.find((row) => row.id === decodeURIComponent(one[1]));
        send(res, item ? 200 : 404, item || { error: "not found" });
      }).catch((error) => send(res, 500, { error: error.message }));
      return;
    }
    if (url.pathname === "/items" && req.method === "POST") {
      if (!requireOwner(req, res)) return;
      readBody(req).then((body) => createCatalogItem(body)).then((item) => send(res, 201, item))
        .catch((error) => send(res, error.status || 400, { error: error.message || "bad request" }));
      return;
    }
    if (one && (req.method === "PUT" || req.method === "PATCH")) {
      if (!requireOwner(req, res)) return;
      readBody(req).then((body) => updateCatalogItem(decodeURIComponent(one[1]), body)).then((item) => send(res, 200, item))
        .catch((error) => send(res, error.status || 400, { error: error.message || "bad request" }));
      return;
    }
    const movement = url.pathname.match(/^\/items\/([^/]+)\/(sale|return)$/);
    if (movement && req.method === "POST") {
      const shopper = shopSession(req);
      if (!shopper) {
        send(res, 401, { error: "shop session required" });
        return;
      }
      const id = decodeURIComponent(movement[1]);
      const selling = movement[2] === "sale";
      readBody(req).then(async (body) => {
        const saved = selling
          ? await sellItem(id, body.quantity, body.lineId, shopper)
          : await returnItem(id, body.quantity, body.saleId, body.lineId, shopper);
        send(res, 200, saved);
      }).catch((error) => send(res, error.status || 400, {
        error: error.message || "bad request",
        ...(Number.isFinite(error.stock) ? { stock: error.stock } : {}),
      }));
      return;
    }
    if (one && req.method === "DELETE") {
      if (!requireOwner(req, res)) return;
      deleteCatalogItem(decodeURIComponent(one[1]))
        .then((removed) => send(res, 200, removed))
        .catch((error) => send(res, error.status || 500, { error: error.message || "bad request" }));
      return;
    }
    send(res, 404, { error: "not found" });
  });
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const port = Number(process.env.PORT || 4101);
  createCatalogServer().listen(port, "0.0.0.0", () => {
    console.log(`catalog ${instance} on ${port}`);
  });
}
