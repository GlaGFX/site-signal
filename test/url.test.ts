import { describe, expect, it } from "vitest";
import { reducePath, reduceReferrer, reduceUrl } from "../src/url.js";

describe("reduceUrl", () => {
  const raw = "https://x.test/a/b?utm_source=fb&utm_content=ad1&gclid=g&gbraid=gb&wbraid=wb&msclkid=m&fbclid=f&name=Jo&phone=07000#frag";

  it("keeps utm_* only without marketing consent", () => {
    const r = reduceUrl(raw, false)!;
    expect(r.url).toBe("https://x.test/a/b?utm_source=fb&utm_content=ad1");
    expect(r.utm).toEqual({ source: "fb", content: "ad1" });
    expect(r.clickIds).toBeUndefined();
  });

  it("keeps all five click ids with marketing consent", () => {
    const r = reduceUrl(raw, true)!;
    expect(r.clickIds).toEqual({ gclid: "g", gbraid: "gb", wbraid: "wb", fbclid: "f", msclkid: "m" });
    expect(r.url).not.toMatch(/name=|phone=|#frag/);
  });

  it("has no query when nothing is allowed", () => {
    expect(reduceUrl("https://x.test/p?q=1", true)).toEqual({ path: "/p", url: "https://x.test/p" });
  });

  it("rejects non-http urls and garbage", () => {
    expect(reduceUrl("javascript:alert(1)", true)).toBeNull();
    expect(reduceUrl("not a url", true)).toBeNull();
  });

  it("clips long params", () => {
    expect(reduceUrl(`https://x.test/?utm_term=${"a".repeat(500)}`, false)!.utm!.term).toHaveLength(200);
  });
});

describe("reduceReferrer / reducePath", () => {
  it("drops the query and fragment from referrers", () => {
    expect(reduceReferrer("https://www.bing.com/search?q=plumber#x")).toBe("https://www.bing.com/search");
    expect(reduceReferrer("android-app://com.google")).toBeUndefined();
    expect(reduceReferrer(undefined)).toBeUndefined();
  });

  it("normalises server paths", () => {
    expect(reducePath("/checkout/done?session=abc")).toBe("/checkout/done");
    expect(reducePath("thanks")).toBe("/thanks");
  });
});
