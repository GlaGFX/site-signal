/** Minimal cookie helpers over plain Web Request/Response headers (no framework import). */
export declare function parseCookies(header: string | null): Map<string, string>;
export interface CookieOptions {
    maxAge: number;
    secure: boolean;
}
/** Serialise a first-party analytics cookie: HttpOnly, SameSite=Lax, Path=/. */
export declare function serializeCookie(name: string, value: string, opts: CookieOptions): string;
/** Anything with a Next.js-style `get(name)` (e.g. `await cookies()`), or a plain record/Map. */
export type CookieSource = {
    get(name: string): {
        value: string;
    } | string | undefined | null;
} | Record<string, string | undefined>;
export declare function readCookie(source: CookieSource | undefined | null, name: string): string | undefined;
