const warned = new Set<string>();

/** console.warn once per process for a given key (config problems, not per-request noise). */
export function warnOnce(key: string, message: string): void {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(message);
}

/** Test helper. */
export function resetWarnings(): void {
  warned.clear();
}
