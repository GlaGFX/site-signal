export interface ConsentChoice {
    analytics: boolean;
    marketing: boolean;
}
export declare const NO_CONSENT: ConsentChoice;
/**
 * Parse the consent cookie a site's banner writes. Accepted values:
 * - a comma/space/pipe separated list of granted categories: "analytics", "analytics,marketing"
 * - "all" / "granted" / "accept" for both, "none" / "denied" / "reject" (or anything else) for neither
 * - JSON: {"analytics":true,"marketing":false}
 * Unknown or malformed values mean no consent.
 */
export declare function parseConsentValue(raw: string | undefined | null): ConsentChoice;
/** Default reader: the named consent cookie on the request. */
export declare function consentFromCookie(cookieName: string): (request: Request) => ConsentChoice;
/** Global Privacy Control: `Sec-GPC: 1` means no marketing, whatever the banner says. */
export declare function applyGpc(choice: ConsentChoice, request: Request): ConsentChoice;
