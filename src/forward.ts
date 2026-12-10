import { FORWARD_TIMEOUT_MS, type SignalEvent } from "./contract.js";

export interface ForwardOptions {
  endpoint: string;
  siteKey: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface ForwardResult {
  ok: boolean;
  status?: number;
}

/**
 * POST a batch to the collector (contract v1). Never throws: a timeout, network
 * error or non-2xx is logged (without event contents) and reported as ok=false.
 */
export async function forwardEvents(events: SignalEvent[], opts: ForwardOptions): Promise<ForwardResult> {
  if (events.length === 0) return { ok: true };
  const doFetch = opts.fetchImpl ?? fetch;
  try {
    const res = await doFetch(opts.endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${opts.siteKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ events }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? FORWARD_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) console.warn(`[site-signal] collector answered ${res.status} for ${events.length} event(s)`);
    return { ok: res.ok, status: res.status };
  } catch (err) {
    const reason = err instanceof Error ? err.name : "unknown";
    console.warn(`[site-signal] could not reach the collector (${reason}); ${events.length} event(s) dropped`);
    return { ok: false };
  }
}
