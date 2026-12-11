import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { catalog as seed } from "../../public/catalog.js";
import { bearer } from "../lib/jwt.js";
import { readJson, writeJson } from "../lib/json-store.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../..");
const file = process.env.CATALOG_FILE || path.join(root, "data", "catalog.json");
const secret = process.env.JWT_SECRET || "";
const instance = process.env.INSTANCE || "catalog";
const cacheMs = Number(process.env.CATALOG_CACHE_MS ?? 2000);
let cache = null;
let cacheAt = 0;
let cacheMtime = 0;

function readDisk() {
  const saved = readJson(file, null);
  if (Array.isArray(saved?.items) && saved.items.length) return saved.items;
  if (cache?.length) return cache.map((item) => ({ ...item }));
  return seed.map((item) => ({ ...item }));
}

function remember(items) {
  cache = items;
  cacheAt = Date.now();
  try {
    cacheMtime = fs.statSync(file).mtimeMs;
  } catch {
    cacheMtime = 0;
  }
}

function load() {
  let mtime = 0;
  try {
    mtime = fs.statSync(file).mtimeMs;
  } catch {
    mtime = 0;
  }
  if (cache && mtime === cacheMtime && Date.now() - cacheAt < cacheMs) return cache;
  const items = readDisk();
  if (!mtime) writeJson(file, { items });
  remember(items);
  return items;
}

function save(items) {
  writeJson(file, { items });
  remember(items);
}

function withCatalog(change) {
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
    const items = readDisk();
    const next = change(items);
    save(next);
    return next;
  } finally {
    fs.closeSync(fd);
    fs.unlinkSync(lock);
  }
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
  };
}

function requireOwner(req, res) {
  const owner = bearer(req, secret);
  if (!owner?.sub) {
    send(res, 401, { error: "login required" });
    return null;
  }
  return owner;
}

export function createCatalogServer() {
  return http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname === "/health") {
      send(res, 200, { ok: true, role: "catalog", instance });
      return;
    }
    if (url.pathname === "/items" && req.method === "GET") {
      send(res, 200, { items: load(), instance });
      return;
    }
    const one = url.pathname.match(/^\/items\/([^/]+)$/);
    if (one && req.method === "GET") {
      const item = load().find((row) => row.id === decodeURIComponent(one[1]));
      send(res, item ? 200 : 404, item || { error: "not found" });
      return;
    }
    if (url.pathname === "/items" && req.method === "POST") {
      if (!requireOwner(req, res)) return;
      readBody(req).then((body) => {
        const item = normalize(body);
        withCatalog((items) => {
          if (items.some((row) => row.id === item.id)) {
            const error = new Error("id already exists");
            error.status = 409;
            throw error;
          }
          items.push(item);
          return items;
        });
        send(res, 201, item);
      }).catch((error) => send(res, error.status || 400, { error: error.message || "bad request" }));
      return;
    }
    if (one && (req.method === "PUT" || req.method === "PATCH")) {
      if (!requireOwner(req, res)) return;
      readBody(req).then((body) => {
        const id = decodeURIComponent(one[1]);
        let saved = null;
        withCatalog((items) => {
          const index = items.findIndex((row) => row.id === id);
          if (index < 0) {
            const error = new Error("not found");
            error.status = 404;
            throw error;
          }
          items[index] = normalize({ ...body, id: items[index].id }, items[index]);
          saved = items[index];
          return items;
        });
        send(res, 200, saved);
      }).catch((error) => send(res, error.status || 400, { error: error.message || "bad request" }));
      return;
    }
    if (one && req.method === "DELETE") {
      if (!requireOwner(req, res)) return;
      const id = decodeURIComponent(one[1]);
      let removed = null;
      try {
        withCatalog((items) => {
          if (!items.some((row) => row.id === id)) {
            const error = new Error("not found");
            error.status = 404;
            throw error;
          }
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
      } catch (error) {
        send(res, error.status || 500, { error: error.message || "bad request" });
        return;
      }
      send(res, 200, { deleted: id, removed });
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
