import { CONVERSION_NAME_MAX, DEFAULT_ENDPOINT, SESSION_COOKIE, VISITOR_COOKIE, } from "./contract.js";
import { readCookie } from "./cookies.js";
import { forwardEvents } from "./forward.js";
import { isValidId, randomId } from "./ids.js";
import { reducePath } from "./url.js";
import { warnOnce } from "./warn.js";
/**
 * Send a conversion from server code (webhooks, server actions). Never throws;
 * resolves { ok: false } when tracking is off or the collector can't be reached.
 *
 * Consent is "granted" only when a gfx_vid cookie (or an explicit visitorId) is
 * present, because that cookie only exists after analytics consent.
 */
export async function trackServerConversion(input) {
    try {
        const siteKey = input.siteKey ?? process.env.GFX_SITE_KEY ?? "";
        if (!siteKey) {
            warnOnce("no-key", "[site-signal] GFX_SITE_KEY is not set; tracking is off");
            return { ok: false };
        }
        const name = typeof input.name === "string"
            ? input.name.trim().slice(0, CONVERSION_NAME_MAX)
            : "";
        if (!name)
            return { ok: false };
        const cookieVid = readCookie(input.cookies, VISITOR_COOKIE);
        const cookieSid = readCookie(input.cookies, SESSION_COOKIE);
        const visitorId = [input.visitorId, cookieVid].find(isValidId);
        const sessionId = [input.sessionId, cookieSid].find(isValidId);
        const event = {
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
            endpoint: input.endpoint ?? process.env.GFX_SIGNAL_ENDPOINT ?? DEFAULT_ENDPOINT,
            siteKey,
            timeoutMs: input.timeoutMs,
            fetchImpl: input.fetchImpl,
        });
    }
    catch (err) {
        console.warn("[site-signal] server conversion error", err instanceof Error ? err.message : err);
        return { ok: false };
    }
}
