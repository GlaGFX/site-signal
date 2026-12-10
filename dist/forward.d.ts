import { type SignalEvent } from "./contract.js";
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
export declare function forwardEvents(events: SignalEvent[], opts: ForwardOptions): Promise<ForwardResult>;
