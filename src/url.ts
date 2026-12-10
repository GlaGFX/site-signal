import { CLICK_ID_KEYS, PARAM_MAX, URL_MAX, UTM_KEYS, type ClickIds, type Utm } from "./contract.js";

function clip(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value;
}

function safeParse(raw: string, base?: string): URL | null {
  try {
    return new URL(raw, base);
  } catch {
    return null;
  }
}

export interface ReducedUrl {
  /** Path only, never a query string or fragment. */
  path: string;
  /** origin + path + only the allowed params (utm_*, and click ids when allowed). */
  url: string;
  utm?: Utm;
  clickIds?: ClickIds;
}

/**
 * Reduce a page URL to what the contract allows: utm_* always, click ids only
 * when `keepClickIds` (marketing consent). Everything else, including any
 * personal data someone put in a query string, and the fragment, is dropped.
 */
export function reduceUrl(raw: string, keepClickIds: boolean): ReducedUrl | null {
  const parsed = safeParse(raw);
  if (!parsed || (parsed.protocol !== "https:" && parsed.protocol !== "http:")) return null;

  const kept = new URLSearchParams();
  const utm: Utm = {};
  for (const key of UTM_KEYS) {
    const v = parsed.searchParams.get(`utm_${key}`)?.trim();
    if (v) {
      utm[key] = clip(v, PARAM_MAX);
      kept.set(`utm_${key}`, utm[key]);
    }
  }
  const clickIds: ClickIds = {};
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
  const out: ReducedUrl = { path, url };
  if (Object.keys(utm).length) out.utm = utm;
  if (Object.keys(clickIds).length) out.clickIds = clickIds;
  return out;
}

/** Referrer reduced to origin + path (no query, no fragment), or undefined. */
export function reduceReferrer(raw: unknown): string | undefined {
  if (typeof raw !== "string" || !raw) return undefined;
  const parsed = safeParse(raw);
  if (!parsed || (parsed.protocol !== "https:" && parsed.protocol !== "http:")) return undefined;
  return clip(`${parsed.origin}${parsed.pathname}`, URL_MAX);
}

/** Normalise a bare path (no query/fragment) for server-side events. */
export function reducePath(raw: string): string {
  const parsed = safeParse(raw, "http://local.invalid");
  const path = parsed?.pathname || "/";
  return clip(path.startsWith("/") ? path : `/${path}`, URL_MAX);
}

/** Host of a URL, lower-cased, or null. */
export function hostOf(raw: string): string | null {
  return safeParse(raw)?.host.toLowerCase() ?? null;
}
