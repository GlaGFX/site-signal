/**
 * Collector contract v1: the exact event shape the receiving endpoint accepts.
 * Field names are snake_case on the wire on purpose; do not rename them.
 */
export declare const DEFAULT_ENDPOINT = "https://app.glasgowgfx.com/api/integrations/sites/events";
export declare const VISITOR_COOKIE = "gfx_vid";
export declare const SESSION_COOKIE = "gfx_sid";
export declare const DEFAULT_CONSENT_COOKIE = "gfx_consent";
/** 13 months, in seconds (browsers cap cookie lifetimes at 400 days). */
export declare const VISITOR_MAX_AGE: number;
/** 30 minutes of inactivity ends a session; refreshed on every event. */
export declare const SESSION_MAX_AGE: number;
export declare const MAX_EVENTS_PER_BATCH = 100;
export declare const FORWARD_TIMEOUT_MS = 2000;
export type EventType = "pageview" | "form" | "conversion";
export type ConsentState = "granted" | "denied";
export interface Utm {
    source?: string;
    medium?: string;
    campaign?: string;
    term?: string;
    content?: string;
}
export interface ClickIds {
    gclid?: string;
    gbraid?: string;
    wbraid?: string;
    fbclid?: string;
    msclkid?: string;
}
export interface Conversion {
    name: string;
    value_pence?: number;
    currency?: "GBP";
}
export interface SignalEvent {
    event_id: string;
    visitor_id: string;
    session_id: string;
    consent: ConsentState;
    type: EventType;
    path: string;
    url?: string;
    referrer?: string;
    utm?: Utm;
    click_ids?: ClickIds;
    form_id?: string;
    conversion?: Conversion;
    occurred_at: string;
}
export interface SignalBatch {
    events: SignalEvent[];
}
export declare const UTM_KEYS: readonly ["source", "medium", "campaign", "term", "content"];
export declare const CLICK_ID_KEYS: readonly ["gclid", "gbraid", "wbraid", "fbclid", "msclkid"];
/** event_id, visitor_id and session_id share this shape. */
export declare const ID_PATTERN: RegExp;
export declare const CONVERSION_NAME_MAX = 60;
export declare const FORM_ID_MAX = 120;
export declare const URL_MAX = 2048;
export declare const PARAM_MAX = 200;
