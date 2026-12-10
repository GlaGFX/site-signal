/** Minimal cookie helpers over plain Web Request/Response headers (no framework import). */

export function parseCookies(header: string | null): Map<string, string> {
  const out = new Map<string, string>();
  if (!header) return out;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 1) continue;
    const name = part.slice(0, eq).trim();
    let value = part.slice(eq + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    if (!name || out.has(name)) continue;
    try {
      out.set(name, decodeURIComponent(value));
    } catch {
      out.set(name, value);
    }
  }
  return out;
}

export interface CookieOptions {
  maxAge: number;
  secure: boolean;
}

/** Serialise a first-party analytics cookie: HttpOnly, SameSite=Lax, Path=/. */
export function serializeCookie(name: string, value: string, opts: CookieOptions): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Max-Age=${Math.max(0, Math.floor(opts.maxAge))}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (opts.secure) parts.push("Secure");
  return parts.join("; ");
}

/** Anything with a Next.js-style `get(name)` (e.g. `await cookies()`), or a plain record/Map. */
export type CookieSource =
  | { get(name: string): { value: string } | string | undefined | null }
  | Record<string, string | undefined>;

export function readCookie(source: CookieSource | undefined | null, name: string): string | undefined {
  if (!source) return undefined;
  if (typeof (source as { get?: unknown }).get === "function") {
    const got = (source as { get(name: string): { value: string } | string | undefined | null }).get(name);
    if (typeof got === "string") return got;
    return got?.value;
  }
  const v = (source as Record<string, string | undefined>)[name];
  return typeof v === "string" ? v : undefined;
}
