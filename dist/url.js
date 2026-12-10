import { CLICK_ID_KEYS, PARAM_MAX, URL_MAX, UTM_KEYS } from "./contract.js";
function clip(value, max) {
    return value.length > max ? value.slice(0, max) : value;
}
function safeParse(raw, base) {
    try {
        return new URL(raw, base);
    }
    catch {
        return null;
    }
}
/**
 * Reduce a page URL to what the contract allows: utm_* always, click ids only
 * when `keepClickIds` (marketing consent). Everything else, including any
 * personal data someone put in a query string, and the fragment, is dropped.
 */
export function reduceUrl(raw, keepClickIds) {
    const parsed = safeParse(raw);
    if (!parsed || (parsed.protocol !== "https:" && parsed.protocol !== "http:"))
        return null;
    const kept = new URLSearchParams();
    const utm = {};
    for (const key of UTM_KEYS) {
        const v = parsed.searchParams.get(`utm_${key}`)?.trim();
        if (v) {
            utm[key] = clip(v, PARAM_MAX);
            kept.set(`utm_${key}`, utm[key]);
        }
    }
    const clickIds = {};
    if (keepClickIds) {
        for (const key of CLICK_ID_KEYS) {
            const v = parsed.searchParams.get(key)?.trim();
            if (v) {
                clickIds[key] = clip(v, PARAM_MAX);
                kept.set(key, clickIds[key]);
            }
        }
    }
    const path = clip(parsed.pathname || "/", URL_MAX);
    const query = kept.toString();
    const url = clip(`${parsed.origin}${path}${query ? `?${query}` : ""}`, URL_MAX);
    const out = { path, url };
    if (Object.keys(utm).length)
        out.utm = utm;
    if (Object.keys(clickIds).length)
        out.clickIds = clickIds;
    return out;
}
/** Referrer reduced to origin + path (no query, no fragment), or undefined. */
export function reduceReferrer(raw) {
    if (typeof raw !== "string" || !raw)
        return undefined;
    const parsed = safeParse(raw);
    if (!parsed || (parsed.protocol !== "https:" && parsed.protocol !== "http:"))
        return undefined;
    return clip(`${parsed.origin}${parsed.pathname}`, URL_MAX);
}
/** Normalise a bare path (no query/fragment) for server-side events. */
export function reducePath(raw) {
    const parsed = safeParse(raw, "http://local.invalid");
    const path = parsed?.pathname || "/";
    return clip(path.startsWith("/") ? path : `/${path}`, URL_MAX);
}
/** Host of a URL, lower-cased, or null. */
export function hostOf(raw) {
    return safeParse(raw)?.host.toLowerCase() ?? null;
}
