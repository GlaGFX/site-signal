// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/", search: "" }));
vi.mock("next/navigation.js", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
}));

import { GfxSignal, gfxConversion } from "../src/client/index.js";

type Sent = { url: string; events: Array<Record<string, unknown>> };
let sent: Sent[];
let beacon: ReturnType<typeof vi.fn>;

async function bodyOf(data: unknown): Promise<string> {
  if (data instanceof Blob) return data.text();
  return String(data);
}

beforeEach(() => {
  sent = [];
  nav.pathname = "/";
  nav.search = "";
  beacon = vi.fn((url: string, data: unknown) => {
    void bodyOf(data).then((b) => sent.push({ url, events: (JSON.parse(b) as Sent).events }));
    return true;
  });
  Object.defineProperty(navigator, "sendBeacon", { value: beacon, configurable: true, writable: true });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const flush = () => act(async () => new Promise((r) => setTimeout(r, 0)));

describe("<GfxSignal />", () => {
  it("sends one pageview on mount with a UUID event id, and another on navigation", async () => {
    const { rerender } = render(<GfxSignal />);
    await flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe("/api/gfx/e");
    const first = sent[0]!.events[0]!;
    expect(first.type).toBe("pageview");
    expect(first.event_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(first.url).toBe(window.location.href);

    nav.pathname = "/bathrooms";
    rerender(<GfxSignal />);
    await flush();
    expect(sent).toHaveLength(2);
    expect(sent[1]!.events[0]!.referrer).toBeUndefined();

    rerender(<GfxSignal />); // same route: no duplicate
    await flush();
    expect(sent).toHaveLength(2);
  });

  it("sends form id/name on submit, never field values, and skips data-gfx-ignore", async () => {
    render(
      <>
        <GfxSignal />
        <form id="enquiry" onSubmit={(e) => e.preventDefault()}>
          <input name="phone" defaultValue="07000 000000" />
          <button type="submit">Send</button>
        </form>
        <form name="newsletter" onSubmit={(e) => e.preventDefault()}>
          <input name="id" defaultValue="shadow" />
        </form>
        <form id="secret" data-gfx-ignore onSubmit={(e) => e.preventDefault()} />
      </>,
    );
    await flush();
    sent = [];
    fireEvent.submit(document.getElementById("enquiry")!);
    fireEvent.submit(document.querySelector('form[name="newsletter"]')!);
    fireEvent.submit(document.getElementById("secret")!);
    await flush();
    const forms = sent.map((s) => s.events[0]!);
    expect(forms.map((f) => f.form_id)).toEqual(["enquiry", "newsletter"]);
    expect(JSON.stringify(sent)).not.toContain("07000");
  });

  it("exposes window.gfxSignal.conversion and gfxConversion with pence", async () => {
    render(<GfxSignal />);
    await flush();
    sent = [];
    window.gfxSignal!.conversion("lead");
    gfxConversion("bathroom_plan", 300000);
    gfxConversion("bad", 1.5);
    await flush();
    expect(sent.map((s) => s.events[0]!.conversion)).toEqual([
      { name: "lead" },
      { name: "bathroom_plan", value_pence: 300000 },
      { name: "bad" },
    ]);
  });

  it("records tel: clicks as a conversion when asked, without the number", async () => {
    render(
      <>
        <GfxSignal telClickConversion="call_click" />
        <a href="tel:+441410000000" onClick={(e) => e.preventDefault()}>
          <span>Call</span>
        </a>
        <a href="/contact" onClick={(e) => e.preventDefault()}>
          Contact
        </a>
      </>,
    );
    await flush();
    sent = [];
    fireEvent.click(document.querySelector("span")!);
    fireEvent.click(document.querySelector('a[href="/contact"]')!);
    await flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.events[0]!.conversion).toEqual({ name: "call_click" });
    expect(JSON.stringify(sent)).not.toContain("441410000000");
  });

  it("falls back to fetch keepalive when sendBeacon refuses", async () => {
    beacon.mockReturnValue(false);
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<GfxSignal endpoint="/custom/collect" />);
    await flush();
    expect(fetchMock).toHaveBeenCalledWith("/custom/collect", expect.objectContaining({ method: "POST", keepalive: true }));
    vi.unstubAllGlobals();
  });
});
