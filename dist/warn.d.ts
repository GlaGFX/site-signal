/** console.warn once per process for a given key (config problems, not per-request noise). */
export declare function warnOnce(key: string, message: string): void;
/** Test helper. */
export declare function resetWarnings(): void;
