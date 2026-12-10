const warned = new Set();
/** console.warn once per process for a given key (config problems, not per-request noise). */
export function warnOnce(key, message) {
    if (warned.has(key))
        return;
    warned.add(key);
    console.warn(message);
}
/** Test helper. */
export function resetWarnings() {
    warned.clear();
}
