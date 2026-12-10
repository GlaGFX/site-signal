/** Minimal cookie helpers over plain Web Request/Response headers (no framework import). */
export function parseCookies(header) {
    const out = new Map();
    if (!header)
        return out;
    for (const part of header.split(";")) {
        const eq = part.indexOf("=");
        if (eq < 1)
            continue;
        const name = part.slice(0, eq).trim();
        let value = part.slice(eq + 1).trim();
        if (value.startsWith('"') && value.endsWith('"'))
            value = value.slice(1, -1);
        if (!name || out.has(name))
            continue;
        try {
            out.set(name, decodeURIComponent(value));
        }
        catch {
            out.set(name, value);
        }
    }
    return out;
}
/** Serialise a first-party analytics cookie: HttpOnly, SameSite=Lax, Path=/. */
export function serializeCookie(name, value, opts) {
    const parts = [
        `${name}=${encodeURIComponent(value)}`,
        `Max-Age=${Math.max(0, Math.floor(opts.maxAge))}`,
        "Path=/",
        "HttpOnly",
        "SameSite=Lax",
    ];
    if (opts.secure)
        parts.push("Secure");
    return parts.join("; ");
}
export function readCookie(source, name) {
    if (!source)
        return undefined;
    if (typeof source.get === "function") {
        const got = source.get(name);
        if (typeof got === "string")
            return got;
        return got?.value;
    }
    const v = source[name];
    return typeof v === "string" ? v : undefined;
}
