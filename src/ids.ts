import { ID_PATTERN } from "./contract.js";

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(key: string, message: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message)));
}

/** UTC calendar day, e.g. "2026-12-10". */
export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/**
 * The salt for one UTC day, derived from the long-lived secret. It is never
 * stored, so yesterday's cookieless ids cannot be linked to today's.
 */
export async function dailySalt(secret: string, now: Date): Promise<string> {
  return toBase64Url(await hmac(secret, `gfx-signal-salt:${utcDay(now)}`));
}

export interface CookielessInput {
  ip: string;
  userAgent: string;
  host: string;
}

/**
 * Cookieless visitor and session ids for visitors without analytics consent:
 * HMAC(daily salt, ip + ua + host). Stable within a UTC day, different the next
 * day, and computed only on the server (never sent to the browser). A cookieless
 * "session" lasts the visitor-day.
 */
export async function cookielessIds(
  secret: string,
  input: CookielessInput,
  now: Date,
): Promise<{ visitorId: string; sessionId: string }> {
  const salt = await dailySalt(secret, now);
  const base = `${input.ip}\n${input.userAgent}\n${input.host.toLowerCase()}`;
  const [v, s] = await Promise.all([hmac(salt, `v\n${base}`), hmac(salt, `s\n${base}`)]);
  return {
    visitorId: `cl_${toBase64Url(v).slice(0, 32)}`,
    sessionId: `cs_${toBase64Url(s).slice(0, 32)}`,
  };
}

/** A random id for a new visitor or session cookie (32 url-safe chars). */
export function randomId(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export function isValidId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value);
}
