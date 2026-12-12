import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkPassword, hashPassword } from "../lib/password.js";
import { readJson, writeJson } from "../lib/json-store.js";
import { readOwners, usingDatabase, writeOwners } from "../lib/pg-store.js";
import { bearer, signToken } from "../lib/jwt.js";
import { securityHeaders } from "../../guard.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../..");
const instance = process.env.INSTANCE || "auth";

function ownersFile() {
  return process.env.OWNERS_FILE || path.join(root, "data", "owners.json");
}

function jwtSecret() {
  return process.env.JWT_SECRET || "";
}

async function owners() {
  if (usingDatabase()) {
    const saved = await readOwners();
    if (saved.length) return saved;
    const username = process.env.ADMIN_USER || "owner";
    const password = process.env.ADMIN_PASSWORD || "";
    if (!password) return [];
    const created = [{ username, passwordHash: hashPassword(password), role: "owner" }];
    await writeOwners(created);
    return created;
  }
  const saved = readJson(ownersFile(), null);
  if (Array.isArray(saved?.owners) && saved.owners.length) return saved.owners;
  const username = process.env.ADMIN_USER || "owner";
  const password = process.env.ADMIN_PASSWORD || "";
  if (!password) return [];
  const created = [{ username, passwordHash: hashPassword(password), role: "owner" }];
  writeJson(ownersFile(), { owners: created });
  return created;
}

function send(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...securityHeaders(),
  });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 4096) {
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

export function handleAuth(req, res, pathname) {
  if (pathname === "/login" && req.method === "POST") {
    readBody(req).then(async (body) => {
      const secret = jwtSecret();
      if (!secret) {
        send(res, 503, { error: "JWT_SECRET is not set" });
        return;
      }
      const owner = (await owners()).find((row) => row.username === String(body.username || ""));
      if (process.env.RAILWAY_ENVIRONMENT && String(body.password || "") === "owner") {
        send(res, 401, { error: "wrong username or password" });
        return;
      }
      if (!owner || !checkPassword(body.password, owner.passwordHash)) {
        send(res, 401, { error: "wrong username or password" });
        return;
      }
      const token = signToken({ sub: owner.username, role: owner.role }, secret);
      send(res, 200, { token, username: owner.username, role: owner.role });
    }).catch(() => send(res, 400, { error: "bad request" }));
    return;
  }
  if (pathname === "/me" && req.method === "GET") {
    const owner = bearer(req, jwtSecret());
    if (!owner?.sub) {
      send(res, 401, { error: "login required" });
      return;
    }
    send(res, 200, { username: owner.sub, role: owner.role });
    return;
  }
  send(res, 404, { error: "not found" });
}

export function createAuthServer() {
  return http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname === "/health") {
      send(res, 200, { ok: true, role: "auth", instance, store: usingDatabase() ? "postgres" : "file" });
      return;
    }
    handleAuth(req, res, url.pathname);
  });
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const port = Number(process.env.PORT || 4201);
  createAuthServer().listen(port, "0.0.0.0", () => {
    console.log(`auth ${instance} on ${port}`);
  });
}
