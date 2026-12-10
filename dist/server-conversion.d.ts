import { type CookieSource } from "./cookies.js";
import { type ForwardResult } from "./forward.js";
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
export declare function trackServerConversion(input: ServerConversionInput): Promise<ForwardResult>;
