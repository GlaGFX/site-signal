import {
  CONVERSION_NAME_MAX,
  DEFAULT_ENDPOINT,
  SESSION_COOKIE,
  VISITOR_COOKIE,
  type SignalEvent,
} from "./contract.js";
import { readCookie, type CookieSource } from "./cookies.js";
import { forwardEvents, type ForwardResult } from "./forward.js";
import { isValidId, randomId } from "./ids.js";
import { reducePath } from "./url.js";
import { warnOnce } from "./warn.js";

export interface ServerConversionInput {
  /** Conversion name, e.g. "purchase" or "booking_confirmed" (max 60 chars). */
  name: string;
  /** Value in pence (integer >= 0). */
  valuePence?: number;
  currency?: "GBP";
  /** Page or flow the conversion belongs to; any query string is dropped. */
  path: string;
  /** Visitor id carried through the flow (e.g. stored in Stripe metadata). Falls back to the gfx_vid cookie. */
  visitorId?: string;
  sessionId?: string;
  /** Idempotency key, e.g. the Stripe event id. Default: a random UUID. */
  eventId?: string;
  /** `await cookies()` from next/headers, a Map, or a plain record. Used for gfx_vid / gfx_sid. */
  cookies?: CookieSource | null;
  occurredAt?: Date;
  siteKey?: string;
  endpoint?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Send a conversion from server code (webhooks, server actions). Never throws;
 * resolves { ok: false } when tracking is off or the collector can't be reached.
 *
 * Consent is "granted" only when a gfx_vid cookie (or an explicit visitorId) is
 * present, because that cookie only exists after analytics consent.
 */
export async function trackServerConversion(
  input: ServerConversionInput,
): Promise<ForwardResult> {
  try {
    const siteKey = input.siteKey ?? process.env.GFX_SITE_KEY ?? "";
    if (!siteKey) {
      warnOnce(
        "no-key",
        "[site-signal] GFX_SITE_KEY is not set; tracking is off",
      );
      return { ok: false };
    }
    const name =
      typeof input.name === "string"
        ? input.name.trim().slice(0, CONVERSION_NAME_MAX)
        : "";
    if (!name) return { ok: false };

    const cookieVid = readCookie(input.cookies, VISITOR_COOKIE);
    const cookieSid = readCookie(input.cookies, SESSION_COOKIE);
    const visitorId = [input.visitorId, cookieVid].find(isValidId);
    const sessionId = [input.sessionId, cookieSid].find(isValidId);

    const event: SignalEvent = {
      event_id: isValidId(input.eventId) ? input.eventId : crypto.randomUUID(),
      visitor_id: visitorId ?? `srv_${randomId()}`,
      session_id: sessionId ?? `srv_${randomId()}`,
      consent: visitorId && !visitorId.startsWith("cl_") ? "granted" : "denied",
      type: "conversion",
      path: reducePath(input.path),
      conversion: { name },
      occurred_at: (input.occurredAt ?? new Date()).toISOString(),
    };
    const value = input.valuePence;
    if (typeof value === "number" && Number.isInteger(value) && value >= 0) {
      event.conversion = {
        name,
        value_pence: value,
        currency: input.currency ?? "GBP",
      };
    }

    return await forwardEvents([event], {
      endpoint:
        input.endpoint ?? process.env.GFX_SIGNAL_ENDPOINT ?? DEFAULT_ENDPOINT,
      siteKey,
      timeoutMs: input.timeoutMs,
      fetchImpl: input.fetchImpl,
    });
  } catch (err) {
    console.warn(
      "[site-signal] server conversion error",
      err instanceof Error ? err.message : err,
    );
    return { ok: false };
  }
}
