import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../..");
const publicDir = path.join(root, "public");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

function pool(envName) {
  return String(process.env[envName] || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((origin) => ({ origin, up: true, cursor: 0 }));
}

const pools = {
  catalog: pool("CATALOG_UPSTREAMS"),
  auth: pool("AUTH_UPSTREAMS"),
  shopper: pool("SHOPPER_UPSTREAMS"),
};

function pick(name, avoid) {
  const members = pools[name].filter((member) => member.up && member !== avoid);
  if (!members.length) return null;
  return members[Math.floor(Math.random() * members.length)];
}

function probe(member) {
  const url = new URL("/health", member.origin);
  let settled = false;
  const req = http.get(url, (res) => {
    settled = true;
    res.resume();
    member.up = res.statusCode === 200;
  });
  req.setTimeout(800, () => {
    if (settled) return;
    member.up = false;
    req.destroy();
  });
  req.on("error", () => {
    if (!settled) member.up = false;
  });
}

setInterval(() => {
  for (const members of Object.values(pools)) members.forEach(probe);
}, 2000).unref();

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function bufferRequest(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function forward(res, member, prefix, req, body, tried) {
  tried.add(member);
  const incoming = new URL(req.url || "/", "http://localhost");
  const target = new URL(incoming.pathname.replace(prefix, "") || "/", member.origin);
  target.search = incoming.search;
  const headers = { ...req.headers, host: target.host };
  delete headers["transfer-encoding"];
  headers["content-length"] = String(body.length);
  const upstream = http.request(target, { method: req.method, headers }, (response) => {
    res.writeHead(response.statusCode || 502, response.headers);
    response.pipe(res);
  });
  upstream.setTimeout(15000, () => upstream.destroy());
  upstream.on("error", () => {
    member.up = false;
    const next = pick(member.role, member) || pools[member.role].find((row) => row.up && !tried.has(row));
    if (next && !tried.has(next) && !res.headersSent) {
      forward(res, next, prefix, req, body, tried);
      return;
    }
    if (!res.headersSent) send(res, 503, { error: `${member.role} unavailable` });
  });
  upstream.end(body);
}

function proxy(req, res, member, prefix) {
  bufferRequest(req)
    .then((body) => forward(res, member, prefix, req, body, new Set()))
    .catch(() => {
      if (!res.headersSent) send(res, 400, { error: "bad request" });
    });
}

function fileFor(urlPath) {
  const relative = urlPath === "/" ? "index.html" : decodeURIComponent(urlPath).replace(/^\/+/, "");
  const full = path.resolve(publicDir, relative);
  if (full !== publicDir && !full.startsWith(`${publicDir}${path.sep}`)) return null;
  return full;
}

function serveFile(res, file) {
  fs.readFile(file, (error, data) => {
    if (error) {
      send(res, 404, { error: "not found" });
      return;
    }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    res.end(data);
  });
}

export function createGateway() {
  for (const [role, members] of Object.entries(pools)) {
    members.forEach((member) => {
      member.role = role;
      probe(member);
    });
  }
  return http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname === "/health") {
      send(res, 200, {
        ok: true,
        role: "gateway",
        catalog: pools.catalog.map((member) => ({ origin: member.origin, up: member.up })),
        auth: pools.auth.map((member) => ({ origin: member.origin, up: member.up })),
      });
      return;
    }
    if (url.pathname.startsWith("/api/catalog")) {
      const member = pick("catalog");
      if (!member) return send(res, 503, { error: "catalog unavailable" });
      proxy(req, res, member, "/api/catalog");
      return;
    }
    if (url.pathname.startsWith("/api/auth")) {
      const member = pick("auth");
      if (!member) return send(res, 503, { error: "auth unavailable" });
      proxy(req, res, member, "/api/auth");
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      const member = pick("shopper");
      if (!member) return send(res, 503, { error: "shopper unavailable" });
      proxy(req, res, member, "");
      return;
    }
    const file = fileFor(url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname);
    if (!file) return send(res, 400, { error: "bad path" });
    fs.stat(file, (error, stat) => {
      if (!error && stat.isDirectory()) serveFile(res, path.join(file, "index.html"));
      else if (!error && stat.isFile()) serveFile(res, file);
      else if (url.pathname === "/") serveFile(res, path.join(publicDir, "index.html"));
      else send(res, 404, { error: "not found" });
    });
  });
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const port = Number(process.env.PORT || 3000);
  createGateway().listen(port, "0.0.0.0", () => {
    console.log(`gateway on ${port}`);
  });
}
