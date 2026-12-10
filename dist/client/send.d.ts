/** Browser-side sending. No React here, so it can be called from any client code. */
export declare const DEFAULT_COLLECTOR_PATH = "/api/gfx/e";
export declare function setCollectorPath(path: string): void;
export interface OutgoingEvent {
    event_id: string;
    type: "pageview" | "form" | "conversion";
    url: string;
    referrer?: string;
    form_id?: string;
    conversion?: {
        name: string;
        value_pence?: number;
    };
    occurred_at: string;
}
export declare function newEventId(): string;
/** Fire and forget: sendBeacon, falling back to fetch keepalive. Never throws. */
export declare function sendEvent(event: OutgoingEvent): void;
export declare function trackPageview(referrer?: string): void;
export declare function trackForm(formId: string): void;
/**
 * Record a conversion, e.g. gfxConversion("lead") or gfxConversion("bathroom_plan", 300000).
 * valuePence must be a whole number of pence; anything else is sent without a value.
 */
export declare function gfxConversion(name: string, valuePence?: number): void;
