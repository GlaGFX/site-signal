import { describe, expect, it } from "vitest";
import { applyGpc, parseConsentValue } from "../src/consent.js";

describe("parseConsentValue", () => {
  it.each([
    [undefined, false, false],
    ["", false, false],
    ["none", false, false],
    ["denied", false, false],
    ["analytics", true, false],
    ["marketing", false, true],
    ["analytics,marketing", true, true],
    ["Analytics | Marketing", true, true],
    ["all", true, true],
    ["granted", true, true],
    ['{"analytics":true,"marketing":false}', true, false],
    ['{"analytics":"yes"}', false, false],
    ["{broken", false, false],
  ])("%j -> analytics %s, marketing %s", (raw, analytics, marketing) => {
    expect(parseConsentValue(raw)).toEqual({ analytics, marketing });
  });
});

describe("applyGpc", () => {
  const req = (gpc?: string) => new Request("https://x.test", { headers: gpc ? { "sec-gpc": gpc } : {} });
  it("forces marketing off with Sec-GPC: 1 and leaves analytics alone", () => {
    expect(applyGpc({ analytics: true, marketing: true }, req("1"))).toEqual({ analytics: true, marketing: false });
  });
  it("does nothing without the header", () => {
    expect(applyGpc({ analytics: true, marketing: true }, req())).toEqual({ analytics: true, marketing: true });
  });
});
