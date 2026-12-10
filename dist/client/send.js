/** Browser-side sending. No React here, so it can be called from any client code. */
export const DEFAULT_COLLECTOR_PATH = "/api/gfx/e";
let collectorPath = DEFAULT_COLLECTOR_PATH;
export function setCollectorPath(path) {
    collectorPath = path || DEFAULT_COLLECTOR_PATH;
}
export function newEventId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function")
        return crypto.randomUUID();
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
/** Fire and forget: sendBeacon, falling back to fetch keepalive. Never throws. */
export function sendEvent(event) {
    try {
        const body = JSON.stringify({ events: [event] });
        // text/plain keeps the beacon a "simple" request in every browser.
        const type = "text/plain;charset=UTF-8";
        if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
            if (navigator.sendBeacon(collectorPath, new Blob([body], { type })))
                return;
        }
        if (typeof fetch === "function") {
            void fetch(collectorPath, {
                method: "POST",
                body,
                keepalive: true,
                credentials: "same-origin",
                headers: { "Content-Type": type },
            }).catch(() => undefined);
        }
    }
    catch {
        // Tracking must never break the page.
    }
}
function baseEvent(type) {
    return { event_id: newEventId(), type, url: window.location.href, occurred_at: new Date().toISOString() };
}
export function trackPageview(referrer) {
    const event = baseEvent("pageview");
    if (referrer)
        event.referrer = referrer;
    sendEvent(event);
}
export function trackForm(formId) {
    sendEvent({ ...baseEvent("form"), form_id: formId });
}
/**
 * Record a conversion, e.g. gfxConversion("lead") or gfxConversion("bathroom_plan", 300000).
 * valuePence must be a whole number of pence; anything else is sent without a value.
 */
export function gfxConversion(name, valuePence) {
    if (typeof window === "undefined" || typeof name !== "string" || !name.trim())
        return;
    const conversion = { name: name.trim() };
    if (typeof valuePence === "number" && Number.isInteger(valuePence) && valuePence >= 0)
        conversion.value_pence = valuePence;
    sendEvent({ ...baseEvent("conversion"), conversion });
}
