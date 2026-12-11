import crypto from "node:crypto";

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("base64url");
  const hash = crypto.scryptSync(String(password), salt, 32).toString("base64url");
  return `scrypt$${salt}$${hash}`;
}

export function checkPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const next = crypto.scryptSync(String(password), parts[1], 32).toString("base64url");
  const left = Buffer.from(next);
  const right = Buffer.from(parts[2]);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
