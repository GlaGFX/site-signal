import { parseCookies } from "./cookies.js";

export interface ConsentChoice {
  analytics: boolean;
  marketing: boolean;
}

export const NO_CONSENT: ConsentChoice = Object.freeze({ analytics: false, marketing: false });

/**
 * Parse the consent cookie a site's banner writes. Accepted values:
 * - a comma/space/pipe separated list of granted categories: "analytics", "analytics,marketing"
 * - "all" / "granted" / "accept" for both, "none" / "denied" / "reject" (or anything else) for neither
 * - JSON: {"analytics":true,"marketing":false}
 * Unknown or malformed values mean no consent.
 */
export function parseConsentValue(raw: string | undefined | null): ConsentChoice {
  if (!raw) return NO_CONSENT;
  const value = raw.trim();
  if (value.startsWith("{")) {
    try {
      const parsed = JSON.parse(value) as Record<string, unknown>;
      return { analytics: parsed.analytics === true, marketing: parsed.marketing === true };
    } catch {
      return NO_CONSENT;
    }
  }
  const tokens = new Set(value.toLowerCase().split(/[\s,|]+/).filter(Boolean));
  if (tokens.has("all") || tokens.has("granted") || tokens.has("accept")) return { analytics: true, marketing: true };
  return { analytics: tokens.has("analytics"), marketing: tokens.has("marketing") };
}

/** Default reader: the named consent cookie on the request. */
export function consentFromCookie(cookieName: string) {
  return (request: Request): ConsentChoice =>
    parseConsentValue(parseCookies(request.headers.get("cookie")).get(cookieName));
}

/** Global Privacy Control: `Sec-GPC: 1` means no marketing, whatever the banner says. */
export function applyGpc(choice: ConsentChoice, request: Request): ConsentChoice {
  return request.headers.get("sec-gpc")?.trim() === "1" ? { ...choice, marketing: false } : choice;
}
