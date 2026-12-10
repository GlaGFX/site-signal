/** UTC calendar day, e.g. "2026-12-10". */
export declare function utcDay(now: Date): string;
/**
 * The salt for one UTC day, derived from the long-lived secret. It is never
 * stored, so yesterday's cookieless ids cannot be linked to today's.
 */
export declare function dailySalt(secret: string, now: Date): Promise<string>;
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
export declare function cookielessIds(secret: string, input: CookielessInput, now: Date): Promise<{
    visitorId: string;
    sessionId: string;
}>;
/** A random id for a new visitor or session cookie (32 url-safe chars). */
export declare function randomId(): string;
export declare function isValidId(value: unknown): value is string;
