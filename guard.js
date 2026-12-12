import { randomUUID } from "node:crypto";

const shopperPattern = /^[a-f0-9]{32}$/;

export function securityHeaders() {
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": [
      "default-src 'self'",
      "script-src 'self' https://checkout.razorpay.com",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: https://cdn.razorpay.com",
      "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://checkout.razorpay.com",
      "frame-src https://api.razorpay.com https://checkout.razorpay.com",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'",
    ].join("; "),
  };
}

export function clientIp(req) {
  const trust = process.env.TRUST_PROXY === "1" || Boolean(process.env.RAILWAY_ENVIRONMENT);
  const socketAddress = req.socket?.remoteAddress || "";
  if (!trust) return socketAddress;
  // The platform appends the address it actually saw. The first value is whatever the client sent.
  const forwarded = String(req.headers["x-forwarded-for"] || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return forwarded.at(-1) || socketAddress;
}

function cookieValue(req, name) {
  const parts = String(req.headers.cookie || "").split(";");
  for (const part of parts) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

export function readShopperId(req) {
  const value = cookieValue(req, "vs-shop");
  return shopperPattern.test(value) ? value : "";
}

export function newShopperId() {
  return randomUUID().replace(/-/g, "");
}

export function shopperCookie(id, req) {
  const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  return `vs-shop=${id}; HttpOnly; Path=/; Max-Age=43200; SameSite=Lax${secure}`;
}
