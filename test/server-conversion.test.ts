import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trackServerConversion } from "../src/server-conversion.js";
import { resetWarnings } from "../src/warn.js";
import { expectContractV1, forwarded, KEY, okFetch } from "./helpers.js";

beforeEach(() => {
  resetWarnings();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("trackServerConversion", () => {
  it("reads gfx_vid / gfx_sid from a Next-style cookie store and sends a contract v1 conversion", async () => {
    const fetchMock = okFetch();
    const store = new Map([
      ["gfx_vid", { value: "visitor-abc-123" }],
      ["gfx_sid", { value: "session-xyz-789" }],
    ]);
    const at = new Date("2026-12-10T12:00:00Z");
    const result = await trackServerConversion({
      name: "purchase",
      valuePence: 4500,
      path: "/prints/checkout?session_id=cs_live_123",
      eventId: "evt_stripe_0001",
      cookies: { get: (n: string) => store.get(n) },
      occurredAt: at,
      siteKey: KEY,
      fetchImpl: fetchMock,
    });
    expect(result).toEqual({ ok: true, status: 200 });
    const { init, events } = forwarded(fetchMock);
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    expect(events).toEqual([
      {
        event_id: "evt_stripe_0001",
        visitor_id: "visitor-abc-123",
        session_id: "session-xyz-789",
        consent: "granted",
        type: "conversion",
        path: "/prints/checkout",
        conversion: { name: "purchase", value_pence: 4500, currency: "GBP" },
        occurred_at: "2026-12-10T12:00:00.000Z",
      },
    ]);
    expectContractV1(events[0]!);
  });

  it("without cookies or ids: consent denied, server-generated ids", async () => {
    const fetchMock = okFetch();
    await trackServerConversion({ name: "booking_confirmed", path: "/book", siteKey: KEY, fetchImpl: fetchMock });
    const [e] = forwarded(fetchMock).events;
    expect(e!.consent).toBe("denied");
    expect(e!.visitor_id).toMatch(/^srv_/);
    expect(e!.conversion).toEqual({ name: "booking_confirmed" });
    expectContractV1(e!);
  });

  it("explicit visitorId wins over the cookie; plain records work as a cookie source", async () => {
    const fetchMock = okFetch();
    await trackServerConversion({
      name: "lead",
      path: "/",
      visitorId: "explicit-visitor-1",
      cookies: { gfx_vid: "cookie-visitor-1" },
      siteKey: KEY,
      fetchImpl: fetchMock,
    });
    expect(forwarded(fetchMock).events[0]!.visitor_id).toBe("explicit-visitor-1");
  });

  it("drops a non-integer value", async () => {
    const fetchMock = okFetch();
    await trackServerConversion({ name: "lead", path: "/", valuePence: 99.5, siteKey: KEY, fetchImpl: fetchMock });
    expect(forwarded(fetchMock).events[0]!.conversion).toEqual({ name: "lead" });
  });

  it("never throws: no key, empty name, collector down", async () => {
    vi.stubEnv("GFX_SITE_KEY", "");
    expect(await trackServerConversion({ name: "lead", path: "/" })).toEqual({ ok: false });
    expect(await trackServerConversion({ name: " ", path: "/", siteKey: KEY })).toEqual({ ok: false });
    const down = vi.fn<typeof fetch>(async () => {
      throw new TypeError("fetch failed");
    });
    expect(await trackServerConversion({ name: "lead", path: "/", siteKey: KEY, fetchImpl: down })).toEqual({ ok: false });
  });
});
