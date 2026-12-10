import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCollectorRoute, type CollectorOptions } from "../src/collector.js";
import { DEFAULT_ENDPOINT } from "../src/contract.js";
import { resetWarnings } from "../src/warn.js";
import { expectContractV1, forwarded, KEY, makeRequest, NOW, okFetch, pageview, setCookies, SITE, UA } from "./helpers.js";

function route(fetchMock = okFetch(), extra: CollectorOptions = {}) {
  const { POST } = createCollectorRoute({ siteKey: KEY, hmacSecret: "test-secret", fetchImpl: fetchMock, now: () => NOW, ...extra });
  return { POST, fetchMock };
}

beforeEach(() => {
  resetWarnings();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("consent matrix", () => {
  it("no consent: cookieless cl_ id, consent denied, no cookies, no click ids", async () => {
    const { POST, fetchMock } = route();
    const res = await POST(makeRequest());
    expect(res.status).toBe(204);
    expect(setCookies(res)).toEqual([]);
    const [e] = forwarded(fetchMock).events;
    expect(e!.consent).toBe("denied");
    expect(e!.visitor_id).toMatch(/^cl_[A-Za-z0-9_-]{32}$/);
    expect(e!.session_id).toMatch(/^cs_[A-Za-z0-9_-]{32}$/);
    expect(e!.click_ids).toBeUndefined();
    expect(e!.url).not.toContain("gclid");
  });

  it("analytics only: cookies set, consent granted, click ids still dropped", async () => {
    const { POST, fetchMock } = route();
    const res = await POST(makeRequest({ consent: "analytics" }));
    const cookies = setCookies(res);
    expect(cookies.map((c) => c.split("=")[0])).toEqual(["gfx_vid", "gfx_sid"]);
    const [e] = forwarded(fetchMock).events;
    expect(e!.consent).toBe("granted");
    expect(e!.visitor_id).not.toMatch(/^cl_/);
    expect(cookies[0]).toContain(`gfx_vid=${e!.visitor_id}`);
    expect(cookies[1]).toContain(`gfx_sid=${e!.session_id}`);
    expect(e!.click_ids).toBeUndefined();
  });

  it("analytics + marketing: click ids kept", async () => {
    const { POST, fetchMock } = route();
    await POST(makeRequest({ consent: "analytics,marketing" }));
    const [e] = forwarded(fetchMock).events;
    expect(e!.click_ids).toEqual({ gclid: "G-123", fbclid: "F-9" });
    expect(e!.url).toBe(`${SITE}/go/bathrooms?utm_source=google&utm_medium=cpc&utm_campaign=winter&gclid=G-123&fbclid=F-9`);
  });

  it("marketing without analytics: cookieless, and click ids dropped (no consent recorded)", async () => {
    const { POST, fetchMock } = route();
    const res = await POST(makeRequest({ consent: "marketing" }));
    expect(setCookies(res)).toEqual([]);
    const [e] = forwarded(fetchMock).events;
    expect(e!.consent).toBe("denied");
    expect(e!.click_ids).toBeUndefined();
  });

  it("Sec-GPC: 1 forces marketing off even when the banner said yes", async () => {
    const { POST, fetchMock } = route();
    const res = await POST(makeRequest({ consent: "all", headers: { "sec-gpc": "1" } }));
    expect(setCookies(res)).toHaveLength(2);
    const [e] = forwarded(fetchMock).events;
    expect(e!.consent).toBe("granted");
    expect(e!.click_ids).toBeUndefined();
  });

  it("reuses existing visitor and session cookies and refreshes them", async () => {
    const { POST, fetchMock } = route();
    const res = await POST(makeRequest({ consent: "analytics", cookie: "gfx_vid=visitor-abc-123; gfx_sid=session-xyz-789" }));
    const [e] = forwarded(fetchMock).events;
    expect(e!.visitor_id).toBe("visitor-abc-123");
    expect(e!.session_id).toBe("session-xyz-789");
    expect(setCookies(res)[1]).toContain("Max-Age=1800");
  });

  it("expires old cookies when consent is withdrawn", async () => {
    const { POST } = route();
    const res = await POST(makeRequest({ consent: "none", cookie: "gfx_vid=visitor-abc-123; gfx_sid=session-xyz-789" }));
    const cookies = setCookies(res);
    expect(cookies).toHaveLength(2);
    for (const c of cookies) expect(c).toContain("Max-Age=0");
  });

  it("accepts a custom readConsent", async () => {
    const { POST, fetchMock } = route(okFetch(), { readConsent: () => ({ analytics: true, marketing: true }) });
    await POST(makeRequest());
    expect(forwarded(fetchMock).events[0]!.consent).toBe("granted");
  });

  it("honours a custom consent cookie name", async () => {
    const { POST, fetchMock } = route(okFetch(), { consentCookie: "site_consent" });
    await POST(makeRequest({ cookie: "site_consent=analytics" }));
    expect(forwarded(fetchMock).events[0]!.consent).toBe("granted");
  });
});

describe("cookie attributes", () => {
  it("gfx_vid lasts 13 months, gfx_sid 30 minutes, both HttpOnly Secure SameSite=Lax Path=/", async () => {
    const { POST } = route();
    const [vid, sid] = setCookies(await POST(makeRequest({ consent: "analytics" })));
    for (const c of [vid!, sid!]) {
      expect(c).toContain("HttpOnly");
      expect(c).toContain("Secure");
      expect(c).toContain("SameSite=Lax");
      expect(c).toContain("Path=/");
      expect(c).not.toMatch(/Domain=/i);
    }
    expect(vid).toContain(`Max-Age=${395 * 86400}`);
    expect(sid).toContain("Max-Age=1800");
  });
});

describe("query stripping and enrichment", () => {
  it("keeps only utm_* (and click ids with marketing), drops other params and the fragment", async () => {
    const { POST, fetchMock } = route();
    await POST(makeRequest());
    const [e] = forwarded(fetchMock).events;
    expect(e!.path).toBe("/go/bathrooms");
    expect(e!.url).toBe(`${SITE}/go/bathrooms?utm_source=google&utm_medium=cpc&utm_campaign=winter`);
    expect(e!.utm).toEqual({ source: "google", medium: "cpc", campaign: "winter" });
    expect(JSON.stringify(e)).not.toContain("a@b.com");
    expect(JSON.stringify(e)).not.toContain("email");
  });

  it("reduces the referrer to origin + path", async () => {
    const { POST, fetchMock } = route();
    await POST(makeRequest());
    expect(forwarded(fetchMock).events[0]!.referrer).toBe("https://www.google.com/search");
  });

  it("form events carry the form id only; conversions carry name + pence", async () => {
    const { POST, fetchMock } = route();
    await POST(
      makeRequest({
        events: [
          pageview({ event_id: "evt-form-0001", type: "form", form_id: "enquiry", name: "Jo", phone: "0700" }),
          pageview({ event_id: "evt-conv-0001", type: "conversion", conversion: { name: "lead", value_pence: 300000 } }),
          pageview({ event_id: "evt-conv-0002", type: "conversion", conversion: { name: "call", value_pence: 12.5 } }),
        ],
      }),
    );
    const [form, conv, badValue] = forwarded(fetchMock).events;
    expect(form!.form_id).toBe("enquiry");
    expect(JSON.stringify(form)).not.toMatch(/Jo|0700/);
    expect(conv!.conversion).toEqual({ name: "lead", value_pence: 300000, currency: "GBP" });
    expect(badValue!.conversion).toEqual({ name: "call" });
  });

  it("drops events with an unknown type, a foreign host, or a conversion without a name", async () => {
    const { POST, fetchMock } = route();
    await POST(
      makeRequest({
        events: [
          pageview({ type: "click" }),
          pageview({ url: "https://evil.example/go" }),
          pageview({ type: "conversion", conversion: { name: "  " } }),
          pageview({ event_id: "keep-me-0001" }),
        ],
      }),
    );
    const { events } = forwarded(fetchMock);
    expect(events.map((e) => e.event_id)).toEqual(["keep-me-0001"]);
  });

  it("replaces an invalid event_id and an out-of-range occurred_at", async () => {
    const { POST, fetchMock } = route();
    await POST(makeRequest({ events: [pageview({ event_id: "bad id!", occurred_at: "2020-01-01T00:00:00Z" })] }));
    const [e] = forwarded(fetchMock).events;
    expect(e!.event_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(e!.occurred_at).toBe(NOW.toISOString());
  });
});

describe("forwarding payload matches contract v1", () => {
  it("posts { events } with the Bearer key to the default endpoint", async () => {
    const { POST, fetchMock } = route();
    await POST(makeRequest({ consent: "analytics,marketing", cookie: "gfx_vid=visitor-abc-123; gfx_sid=session-xyz-789" }));
    const { url, init, events } = forwarded(fetchMock);
    expect(url).toBe(DEFAULT_ENDPOINT);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${KEY}`);
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    expect(Object.keys(JSON.parse(String(init.body)))).toEqual(["events"]);
    expect(events).toEqual([
      {
        event_id: "evt-0000-0001",
        visitor_id: "visitor-abc-123",
        session_id: "session-xyz-789",
        consent: "granted",
        type: "pageview",
        path: "/go/bathrooms",
        url: `${SITE}/go/bathrooms?utm_source=google&utm_medium=cpc&utm_campaign=winter&gclid=G-123&fbclid=F-9`,
        referrer: "https://www.google.com/search",
        utm: { source: "google", medium: "cpc", campaign: "winter" },
        click_ids: { gclid: "G-123", fbclid: "F-9" },
        occurred_at: "2026-12-10T11:59:58.000Z",
      },
    ]);
    expectContractV1(events[0]!);
  });

  it("every event type passes the contract check in both consent states", async () => {
    for (const consent of ["none", "all"]) {
      const { POST, fetchMock } = route();
      await POST(
        makeRequest({
          consent,
          events: [
            pageview(),
            pageview({ event_id: "evt-form-0001", type: "form" }),
            pageview({ event_id: "evt-conv-0001", type: "conversion", conversion: { name: "bathroom_plan" } }),
          ],
        }),
      );
      const { events } = forwarded(fetchMock);
      expect(events).toHaveLength(3);
      events.forEach(expectContractV1);
    }
  });

  it("uses GFX_SITE_KEY, GFX_SIGNAL_ENDPOINT and GFX_SIGNAL_SALT from the environment by default", async () => {
    vi.stubEnv("GFX_SITE_KEY", KEY);
    vi.stubEnv("GFX_SIGNAL_ENDPOINT", "https://collector.example.test/events");
    vi.stubEnv("GFX_SIGNAL_SALT", "env-secret");
    const fetchMock = okFetch();
    const { POST } = createCollectorRoute({ fetchImpl: fetchMock, now: () => NOW });
    await POST(makeRequest());
    expect(forwarded(fetchMock).url).toBe("https://collector.example.test/events");
  });
});

describe("failure handling", () => {
  it("a collector timeout still answers 204 and does not throw", async () => {
    const hanging = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("timed out", "TimeoutError")));
        }),
    );
    const { POST } = route(hanging, { timeoutMs: 20 });
    const res = await POST(makeRequest());
    expect(res.status).toBe(204);
    expect(console.warn).toHaveBeenCalled();
  });

  it("a network error or a 500 from the collector answers 204", async () => {
    const failing = vi.fn<typeof fetch>(async () => {
      throw new TypeError("fetch failed");
    });
    expect((await route(failing).POST(makeRequest())).status).toBe(204);
    const fiveHundred = vi.fn<typeof fetch>(async () => new Response("no", { status: 500 }));
    expect((await route(fiveHundred).POST(makeRequest())).status).toBe(204);
  });

  it("a throwing readConsent still answers 204", async () => {
    const { POST } = route(okFetch(), {
      readConsent: () => {
        throw new Error("boom");
      },
    });
    expect((await POST(makeRequest())).status).toBe(204);
  });

  it("no site key: no-op, warns once, sets no cookies", async () => {
    vi.stubEnv("GFX_SITE_KEY", "");
    const fetchMock = okFetch();
    const { POST } = createCollectorRoute({ fetchImpl: fetchMock });
    const a = await POST(makeRequest({ consent: "all" }));
    await POST(makeRequest({ consent: "all" }));
    expect(a.status).toBe(204);
    expect(setCookies(a)).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(vi.mocked(console.warn).mock.calls.filter(([m]) => String(m).includes("GFX_SITE_KEY"))).toHaveLength(1);
  });
});

describe("request checks", () => {
  it("rejects a cross-origin post", async () => {
    const { POST, fetchMock } = route();
    const res = await POST(makeRequest({ headers: { origin: "https://evil.example" } }));
    expect(res.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts no Origin only with Sec-Fetch-Site: same-origin", async () => {
    const { POST } = route();
    const noOrigin = makeRequest();
    const headers = new Headers(noOrigin.headers);
    headers.delete("origin");
    const bare = new Request(noOrigin.url, { method: "POST", headers, body: JSON.stringify({ events: [pageview()] }) });
    expect((await POST(bare)).status).toBe(403);
    headers.set("sec-fetch-site", "same-origin");
    const same = new Request(noOrigin.url, { method: "POST", headers, body: JSON.stringify({ events: [pageview()] }) });
    expect((await POST(same)).status).toBe(204);
  });

  it("rejects an oversized body", async () => {
    const { POST, fetchMock } = route();
    const res = await POST(makeRequest({ body: JSON.stringify({ events: [pageview({ pad: "x".repeat(20_000) })] }) }));
    expect(res.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects bad JSON and empty or oversized batches", async () => {
    const { POST } = route();
    expect((await POST(makeRequest({ body: "not json" }))).status).toBe(400);
    expect((await POST(makeRequest({ events: [] }))).status).toBe(400);
    expect((await POST(makeRequest({ events: Array.from({ length: 21 }, () => pageview()) }))).status).toBe(400);
  });
});

describe("bot filter", () => {
  it.each([
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/120.0.0.0 Safari/537.36",
    "Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)",
    "Screaming Frog SEO Spider/19.0",
    "SomeCrawler/1.0",
    "",
  ])("drops %j without forwarding or cookies", async (ua) => {
    const { POST, fetchMock } = route();
    const res = await POST(makeRequest({ consent: "all", headers: { "user-agent": ua } }));
    expect(res.status).toBe(204);
    expect(setCookies(res)).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lets a normal browser through", async () => {
    const { POST, fetchMock } = route();
    await POST(makeRequest({ headers: { "user-agent": UA } }));
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe("HMAC secret", () => {
  it("never uses the site key as the HMAC secret", async () => {
    const { cookielessIds } = await import("../src/ids.js");
    const { resetProcessSecret } = await import("../src/collector.js");
    vi.stubEnv("GFX_SIGNAL_SALT", "");
    resetProcessSecret();
    const fetchMock = okFetch();
    const { POST } = createCollectorRoute({ siteKey: KEY, fetchImpl: fetchMock, now: () => NOW });
    await POST(makeRequest());
    const [e] = forwarded(fetchMock).events;
    const withKey = await cookielessIds(KEY, { ip: "203.0.113.5", userAgent: UA, host: new URL(SITE).host }, NOW);
    expect(e!.visitor_id).not.toBe(withKey.visitorId);
    expect(e!.visitor_id).toMatch(/^cl_/);
    expect(vi.mocked(console.warn).mock.calls.some(([m]) => String(m).includes("GFX_SIGNAL_SALT is not set"))).toBe(true);
  });

  it("without GFX_SIGNAL_SALT the random secret is stable within the process", async () => {
    const { resetProcessSecret } = await import("../src/collector.js");
    vi.stubEnv("GFX_SIGNAL_SALT", "");
    resetProcessSecret();
    const fetchMock = okFetch();
    const { POST } = createCollectorRoute({ siteKey: KEY, fetchImpl: fetchMock, now: () => NOW });
    await POST(makeRequest());
    await POST(makeRequest());
    expect(forwarded(fetchMock, 1).events[0]!.visitor_id).toBe(forwarded(fetchMock, 0).events[0]!.visitor_id);
  });

  it("uses GFX_SIGNAL_SALT when set, and warns when it is shorter than 32 characters", async () => {
    const { cookielessIds } = await import("../src/ids.js");
    vi.stubEnv("GFX_SIGNAL_SALT", "short-salt");
    const fetchMock = okFetch();
    const { POST } = createCollectorRoute({ siteKey: KEY, fetchImpl: fetchMock, now: () => NOW });
    await POST(makeRequest());
    const expected = await cookielessIds("short-salt", { ip: "203.0.113.5", userAgent: UA, host: new URL(SITE).host }, NOW);
    expect(forwarded(fetchMock).events[0]!.visitor_id).toBe(expected.visitorId);
    expect(vi.mocked(console.warn).mock.calls.some(([m]) => String(m).includes("shorter than 32"))).toBe(true);
  });
});
