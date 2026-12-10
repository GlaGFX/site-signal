import { expect, vi } from "vitest";
import type { SignalEvent } from "../src/contract.js";

export const SITE = "https://shop.example.test";
export const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 Safari/605.1.15";
export const KEY = "gfxs_abcd1234_" + "A".repeat(43);
export const NOW = new Date("2026-12-10T12:00:00.000Z");

export interface ReqInit {
  events?: unknown[];
  body?: string;
  headers?: Record<string, string>;
  cookie?: string;
  consent?: string;
}

export function makeRequest(init: ReqInit = {}): Request {
  const headers: Record<string, string> = {
    origin: SITE,
    "user-agent": UA,
    "x-real-ip": "203.0.113.5",
    "content-type": "text/plain;charset=UTF-8",
    ...init.headers,
  };
  const cookies = [init.cookie, init.consent !== undefined ? `gfx_consent=${init.consent}` : undefined].filter(Boolean);
  if (cookies.length) headers.cookie = cookies.join("; ");
  const body = init.body ?? JSON.stringify({ events: init.events ?? [pageview()] });
  return new Request(`${SITE}/api/gfx/e`, { method: "POST", headers, body });
}

export function pageview(overrides: Record<string, unknown> = {}) {
  return {
    event_id: "evt-0000-0001",
    type: "pageview",
    url: `${SITE}/go/bathrooms?utm_source=google&utm_medium=cpc&utm_campaign=winter&gclid=G-123&email=a%40b.com&fbclid=F-9#top`,
    referrer: "https://www.google.com/search?q=bathroom+fitter",
    occurred_at: "2026-12-10T11:59:58.000Z",
    ...overrides,
  };
}

export function okFetch() {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ success: true }), { status: 200 }));
}

/** The forwarded batch from a mocked fetch call. */
export function forwarded(fetchMock: ReturnType<typeof okFetch>, call = 0): { url: string; init: RequestInit; events: SignalEvent[] } {
  const args = fetchMock.mock.calls[call];
  if (!args) throw new Error(`no fetch call #${call}`);
  const [url, init] = args as [string, RequestInit];
  return { url, init, events: (JSON.parse(String(init.body)) as { events: SignalEvent[] }).events };
}

export function setCookies(res: Response): string[] {
  return res.headers.getSetCookie();
}

const ALLOWED_KEYS = new Set([
  "event_id", "visitor_id", "session_id", "consent", "type", "path", "url", "referrer",
  "utm", "click_ids", "form_id", "conversion", "occurred_at",
]);
const ID = /^[A-Za-z0-9._:-]{8,64}$/;

/** Structural check of one event against contract v1. */
export function expectContractV1(e: SignalEvent): void {
  for (const k of Object.keys(e)) expect(ALLOWED_KEYS.has(k), `unexpected key ${k}`).toBe(true);
  expect(e.event_id).toMatch(ID);
  expect(e.visitor_id.length).toBeGreaterThanOrEqual(8);
  expect(e.visitor_id.length).toBeLessThanOrEqual(64);
  expect(e.session_id.length).toBeGreaterThanOrEqual(8);
  expect(e.session_id.length).toBeLessThanOrEqual(64);
  expect(["granted", "denied"]).toContain(e.consent);
  expect(["pageview", "form", "conversion"]).toContain(e.type);
  expect(e.path.startsWith("/")).toBe(true);
  expect(e.path).not.toContain("?");
  expect(Number.isNaN(Date.parse(e.occurred_at))).toBe(false);
  if (e.utm) for (const k of Object.keys(e.utm)) expect(["source", "medium", "campaign", "term", "content"]).toContain(k);
  if (e.click_ids) for (const k of Object.keys(e.click_ids)) expect(["gclid", "gbraid", "wbraid", "fbclid", "msclkid"]).toContain(k);
  if (e.form_id !== undefined) expect(e.form_id.length).toBeLessThanOrEqual(120);
  if (e.conversion) {
    for (const k of Object.keys(e.conversion)) expect(["name", "value_pence", "currency"]).toContain(k);
    expect(e.conversion.name.length).toBeLessThanOrEqual(60);
    if (e.conversion.value_pence !== undefined) expect(Number.isInteger(e.conversion.value_pence)).toBe(true);
    if (e.conversion.currency !== undefined) expect(e.conversion.currency).toBe("GBP");
  }
  if (e.type === "form") expect(e.form_id).toBeDefined();
  if (e.type === "conversion") expect(e.conversion).toBeDefined();
}
