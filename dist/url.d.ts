import { type ClickIds, type Utm } from "./contract.js";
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
export declare function reduceUrl(raw: string, keepClickIds: boolean): ReducedUrl | null;
/** Referrer reduced to origin + path (no query, no fragment), or undefined. */
export declare function reduceReferrer(raw: unknown): string | undefined;
/** Normalise a bare path (no query/fragment) for server-side events. */
export declare function reducePath(raw: string): string;
/** Host of a URL, lower-cased, or null. */
export declare function hostOf(raw: string): string | null;
