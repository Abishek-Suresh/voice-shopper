import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hashPassword } from "../services/lib/password.js";
import { readJson, writeJson } from "../services/lib/json-store.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const secret = process.env.JWT_SECRET || "dev-only-change-me";
const adminUser = process.env.ADMIN_USER || "owner";
const adminPassword = process.env.ADMIN_PASSWORD || "owner";
const catalogFile = process.env.CATALOG_FILE || path.join(root, "data", "catalog.json");
const ownersFile = process.env.OWNERS_FILE || path.join(root, "data", "owners.json");
const gatewayPort = process.env.PORT || "3000";

const shared = {
  ...process.env,
  JWT_SECRET: secret,
  ADMIN_USER: adminUser,
  ADMIN_PASSWORD: adminPassword,
  CATALOG_FILE: catalogFile,
  OWNERS_FILE: ownersFile,
};

const existingOwners = readJson(ownersFile, null);
if (!Array.isArray(existingOwners?.owners) || !existingOwners.owners.length) {
  writeJson(ownersFile, {
    owners: [{ username: adminUser, passwordHash: hashPassword(adminPassword), role: "owner" }],
  });
}

const children = [];

function start(name, file, extra) {
  const child = spawn(process.execPath, [file], {
    cwd: root,
    env: { ...shared, ...extra },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const stamp = (chunk) => process.stdout.write(`[${name}] ${chunk}`);
  child.stdout.on("data", stamp);
  child.stderr.on("data", stamp);
  child.on("exit", (code) => {
    if (code && !shutting) console.error(`${name} exited ${code}`);
  });
  children.push(child);
}

let shutting = false;
function stop() {
  shutting = true;
  for (const child of children) child.kill("SIGTERM");
  setTimeout(() => process.exit(0), 300);
}

process.on("SIGINT", stop);
process.on("SIGTERM", stop);

start("catalog-a", "services/catalog/server.js", { PORT: "4101", INSTANCE: "catalog-a" });
start("catalog-b", "services/catalog/server.js", { PORT: "4102", INSTANCE: "catalog-b" });
start("auth-a", "services/auth/server.js", { PORT: "4201", INSTANCE: "auth-a" });
start("auth-b", "services/auth/server.js", { PORT: "4202", INSTANCE: "auth-b" });
start("shopper", "server.js", { PORT: "4301" });
start("gateway", "services/gateway/server.js", {
  PORT: gatewayPort,
  CATALOG_UPSTREAMS: "http://127.0.0.1:4101,http://127.0.0.1:4102",
  AUTH_UPSTREAMS: "http://127.0.0.1:4201,http://127.0.0.1:4202",
  SHOPPER_UPSTREAMS: "http://127.0.0.1:4301",
});

console.log(`Shop floor http://127.0.0.1:${gatewayPort}/`);
console.log(`Owner desk http://127.0.0.1:${gatewayPort}/admin/`);
console.log(`Owner login ${adminUser} / ${adminPassword}`);
