import {
  CONVERSION_NAME_MAX,
  DEFAULT_CONSENT_COOKIE,
  DEFAULT_ENDPOINT,
  FORM_ID_MAX,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  VISITOR_COOKIE,
  VISITOR_MAX_AGE,
  type Conversion,
  type EventType,
  type SignalEvent,
} from "./contract.js";
import { isBot } from "./bot.js";
import { applyGpc, consentFromCookie, type ConsentChoice } from "./consent.js";
import { parseCookies, serializeCookie } from "./cookies.js";
import { forwardEvents } from "./forward.js";
import { cookielessIds, isValidId, randomId } from "./ids.js";
import { hostOf, reduceReferrer, reduceUrl } from "./url.js";
import { warnOnce } from "./warn.js";

export interface CollectorOptions {
  /** Site ingest key. Default: process.env.GFX_SITE_KEY. Unset = the route is a silent no-op. */
  siteKey?: string;
  /** Collector URL. Default: process.env.GFX_SIGNAL_ENDPOINT, then the Glasgow GFX endpoint. */
  endpoint?: string;
  /** Secret (>= 32 chars) for cookieless ids. Default: process.env.GFX_SIGNAL_SALT; never the site key. */
  hmacSecret?: string;
  /** Cookie the site's consent banner writes. Default "gfx_consent". Ignored when readConsent is given. */
  consentCookie?: string;
  /** Custom consent lookup. `Sec-GPC: 1` always forces marketing off afterwards. */
  readConsent?: (request: Request) => ConsentChoice | Promise<ConsentChoice>;
  /** Extra hosts allowed to post (besides the request's own host). */
  allowedHosts?: string[];
  /** Request body cap in bytes. Default 16 KB. */
  maxBodyBytes?: number;
  /** Max browser events accepted per request. Default 20. */
  maxEvents?: number;
  /** Forward timeout. Default 2000 ms. */
  timeoutMs?: number;
  /** For tests. */
  fetchImpl?: typeof fetch;
  /** For tests. */
  now?: () => Date;
}

/** What the browser component sends. Everything is re-validated here. */
interface BrowserEvent {
  event_id?: unknown;
  type?: unknown;
  url?: unknown;
  referrer?: unknown;
  form_id?: unknown;
  conversion?: unknown;
  occurred_at?: unknown;
}

const DEFAULT_MAX_BODY = 16 * 1024;
const DEFAULT_MAX_EVENTS = 20;
const MAX_VALUE_PENCE = 100_000_000; // £1m: anything larger is a bug, not a sale
const PAST_SKEW_MS = 24 * 60 * 60 * 1000;
const FUTURE_SKEW_MS = 5 * 60 * 1000;
const EVENT_TYPES = new Set<EventType>(["pageview", "form", "conversion"]);

const empty = (status: number, headers?: Headers) => new Response(null, { status, headers });

function requestHost(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwarded || request.headers.get("host") || new URL(request.url).host;
  return host.toLowerCase();
}

function clientIp(request: Request): string {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "0.0.0.0";
}

/** Same-origin only: the Origin header must name an allowed host; without one, Sec-Fetch-Site must say same-origin. */
export function isSameOrigin(request: Request, allowed: Set<string>): boolean {
  const origin = request.headers.get("origin");
  if (origin) {
    const host = hostOf(origin);
    return host !== null && allowed.has(host);
  }
  return request.headers.get("sec-fetch-site") === "same-origin";
}

async function readCappedText(request: Request, max: number): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  // eslint-disable-next-line no-control-regex
  const trimmed = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function cleanConversion(raw: unknown): Conversion | null {
  if (!raw || typeof raw !== "object") return null;
  const { name, value_pence } = raw as Record<string, unknown>;
  const cleanName = cleanText(name, CONVERSION_NAME_MAX);
  if (!cleanName) return null;
  const out: Conversion = { name: cleanName };
  if (typeof value_pence === "number" && Number.isInteger(value_pence) && value_pence >= 0 && value_pence <= MAX_VALUE_PENCE) {
    out.value_pence = value_pence;
    out.currency = "GBP";
  }
  return out;
}

function eventTime(raw: unknown, now: Date): string {
  if (typeof raw === "string") {
    const t = Date.parse(raw);
    if (Number.isFinite(t) && t >= now.getTime() - PAST_SKEW_MS && t <= now.getTime() + FUTURE_SKEW_MS) {
      return new Date(t).toISOString();
    }
  }
  return now.toISOString();
}

interface Identity {
  visitorId: string;
  sessionId: string;
  consent: "granted" | "denied";
  marketing: boolean;
}

/** Turn one browser event into a contract v1 event, or null to drop it. */
export function enrichEvent(raw: BrowserEvent, identity: Identity, allowedHosts: Set<string>, now: Date): SignalEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const type = raw.type as EventType;
  if (!EVENT_TYPES.has(type) || typeof raw.url !== "string") return null;
  const urlHost = hostOf(raw.url);
  if (!urlHost || !allowedHosts.has(urlHost)) return null;
  const reduced = reduceUrl(raw.url, identity.marketing);
  if (!reduced) return null;

  const event: SignalEvent = {
    event_id: isValidId(raw.event_id) ? raw.event_id : crypto.randomUUID(),
    visitor_id: identity.visitorId,
    session_id: identity.sessionId,
    consent: identity.consent,
    type,
    path: reduced.path,
    url: reduced.url,
    occurred_at: eventTime(raw.occurred_at, now),
  };
  const referrer = reduceReferrer(raw.referrer);
  if (referrer) event.referrer = referrer;
  if (reduced.utm) event.utm = reduced.utm;
  if (reduced.clickIds) event.click_ids = reduced.clickIds;

  if (type === "form") {
    event.form_id = cleanText(raw.form_id, FORM_ID_MAX) ?? "unnamed";
  } else if (type === "conversion") {
    const conversion = cleanConversion(raw.conversion);
    if (!conversion) return null;
    event.conversion = conversion;
  }
  return event;
}

let processSecret: string | null = null;

/**
 * The pseudonymisation secret for cookieless ids. Never the site key: the ingest
 * credential must not double as the HMAC secret. Without GFX_SIGNAL_SALT, a random
 * secret is made once per process, so ids are only stable within one instance.
 */
export function resolveHmacSecret(explicit?: string): string {
  const configured = explicit || process.env.GFX_SIGNAL_SALT;
  if (configured) {
    if (configured.length < 32) warnOnce("short-salt", "[site-signal] GFX_SIGNAL_SALT is shorter than 32 characters");
    return configured;
  }
  if (!processSecret) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    processSecret = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    warnOnce(
      "no-salt",
      "[site-signal] GFX_SIGNAL_SALT is not set; using a random per-process secret, so cookieless ids won't be stable across instances",
    );
  }
  return processSecret;
}

/** Test helper. */
export function resetProcessSecret(): void {
  processSecret = null;
}

function resolveConfig(options: CollectorOptions) {
  return {
    siteKey: options.siteKey ?? process.env.GFX_SITE_KEY ?? "",
    endpoint: options.endpoint ?? process.env.GFX_SIGNAL_ENDPOINT ?? DEFAULT_ENDPOINT,
  };
}

/**
 * Next.js App Router handler for the same-origin collector, e.g. app/api/gfx/e/route.ts:
 *
 *   export const { POST } = createCollectorRoute({ consentCookie: "site_consent" });
 *
 * Always answers without a body; never throws to the browser.
 */
export function createCollectorRoute(options: CollectorOptions = {}) {
  const readConsent = options.readConsent ?? consentFromCookie(options.consentCookie ?? DEFAULT_CONSENT_COOKIE);
  const maxBody = options.maxBodyBytes ?? DEFAULT_MAX_BODY;
  const maxEvents = options.maxEvents ?? DEFAULT_MAX_EVENTS;
  const extraHosts = (options.allowedHosts ?? []).map((h) => h.toLowerCase());

  async function handle(request: Request): Promise<Response> {
    const config = resolveConfig(options);
    if (!config.siteKey) {
      warnOnce("no-key", "[site-signal] GFX_SITE_KEY is not set; tracking is off");
      return empty(204);
    }
    if (!config.siteKey.startsWith("gfxs_")) warnOnce("key-shape", "[site-signal] GFX_SITE_KEY does not look like a gfxs_ key");

    const allowed = new Set([requestHost(request), ...extraHosts]);
    if (!isSameOrigin(request, allowed)) return empty(403);

    const userAgent = request.headers.get("user-agent") ?? "";
    if (isBot(userAgent)) return empty(204);

    const text = await readCappedText(request, maxBody);
    if (text === null) return empty(413);
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return empty(400);
    }
    const rawEvents = (body as { events?: unknown })?.events;
    if (!Array.isArray(rawEvents) || rawEvents.length === 0 || rawEvents.length > maxEvents) return empty(400);

    const now = options.now?.() ?? new Date();
    const consent = applyGpc(await readConsent(request), request);
    const cookies = parseCookies(request.headers.get("cookie"));
    const headers = new Headers();
    let identity: Identity;

    if (consent.analytics) {
      const vid = cookies.get(VISITOR_COOKIE);
      const sid = cookies.get(SESSION_COOKIE);
      identity = {
        visitorId: isValidId(vid) ? vid : randomId(),
        sessionId: isValidId(sid) ? sid : randomId(),
        consent: "granted",
        marketing: consent.marketing,
      };
      headers.append("Set-Cookie", serializeCookie(VISITOR_COOKIE, identity.visitorId, { maxAge: VISITOR_MAX_AGE, secure: true }));
      headers.append("Set-Cookie", serializeCookie(SESSION_COOKIE, identity.sessionId, { maxAge: SESSION_MAX_AGE, secure: true }));
    } else {
      const ids = await cookielessIds(resolveHmacSecret(options.hmacSecret), { ip: clientIp(request), userAgent, host: requestHost(request) }, now);
      identity = { ...ids, consent: "denied", marketing: false };
      // Consent withdrawn: expire any cookies left from when it was given.
      for (const name of [VISITOR_COOKIE, SESSION_COOKIE]) {
        if (cookies.has(name)) headers.append("Set-Cookie", serializeCookie(name, "", { maxAge: 0, secure: true }));
      }
    }

    const events = rawEvents
      .map((raw) => enrichEvent(raw as BrowserEvent, identity, allowed, now))
      .filter((e): e is SignalEvent => e !== null);

    await forwardEvents(events, {
      endpoint: config.endpoint,
      siteKey: config.siteKey,
      timeoutMs: options.timeoutMs,
      fetchImpl: options.fetchImpl,
    });
    return empty(204, headers);
  }

  async function POST(request: Request): Promise<Response> {
    try {
      return await handle(request);
    } catch (err) {
      console.warn("[site-signal] collector error", err instanceof Error ? err.message : err);
      return empty(204);
    }
  }

  return { POST };
}
