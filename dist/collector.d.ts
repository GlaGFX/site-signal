import { type SignalEvent } from "./contract.js";
import { type ConsentChoice } from "./consent.js";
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
/** Same-origin only: the Origin header must name an allowed host; without one, Sec-Fetch-Site must say same-origin. */
export declare function isSameOrigin(request: Request, allowed: Set<string>): boolean;
interface Identity {
    visitorId: string;
    sessionId: string;
    consent: "granted" | "denied";
    marketing: boolean;
}
/** Turn one browser event into a contract v1 event, or null to drop it. */
export declare function enrichEvent(raw: BrowserEvent, identity: Identity, allowedHosts: Set<string>, now: Date): SignalEvent | null;
/**
 * The pseudonymisation secret for cookieless ids. Never the site key: the ingest
 * credential must not double as the HMAC secret. Without GFX_SIGNAL_SALT, a random
 * secret is made once per process, so ids are only stable within one instance.
 */
export declare function resolveHmacSecret(explicit?: string): string;
/** Test helper. */
export declare function resetProcessSecret(): void;
/**
 * Next.js App Router handler for the same-origin collector, e.g. app/api/gfx/e/route.ts:
 *
 *   export const { POST } = createCollectorRoute({ consentCookie: "site_consent" });
 *
 * Always answers without a body; never throws to the browser.
 */
export declare function createCollectorRoute(options?: CollectorOptions): {
    POST: (request: Request) => Promise<Response>;
};
export {};
