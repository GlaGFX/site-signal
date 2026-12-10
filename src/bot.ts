const BOT_PATTERN = /bot|crawler|crawl|spider|headless|slurp|lighthouse|prerender/i;

/** Basic bot filter: empty user agents and the usual self-declared crawlers. */
export function isBot(userAgent: string | null | undefined): boolean {
  if (!userAgent || !userAgent.trim()) return true;
  return BOT_PATTERN.test(userAgent);
}
