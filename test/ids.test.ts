import { describe, expect, it } from "vitest";
import { cookielessIds, dailySalt, isValidId, randomId } from "../src/ids.js";

const input = { ip: "203.0.113.5", userAgent: "Mozilla/5.0 Test", host: "shop.example.test" };

describe("cookieless ids", () => {
  it("are stable within a UTC day", async () => {
    const morning = await cookielessIds("secret", input, new Date("2026-12-10T00:00:01Z"));
    const night = await cookielessIds("secret", input, new Date("2026-12-10T23:59:59Z"));
    expect(night).toEqual(morning);
    expect(morning.visitorId).toMatch(/^cl_[A-Za-z0-9_-]{32}$/);
    expect(morning.sessionId).toMatch(/^cs_[A-Za-z0-9_-]{32}$/);
    expect(morning.visitorId.slice(3)).not.toBe(morning.sessionId.slice(3));
  });

  it("change across days", async () => {
    const today = await cookielessIds("secret", input, new Date("2026-12-10T23:59:59Z"));
    const tomorrow = await cookielessIds("secret", input, new Date("2026-12-11T00:00:00Z"));
    expect(tomorrow.visitorId).not.toBe(today.visitorId);
    expect(tomorrow.sessionId).not.toBe(today.sessionId);
  });

  it("differ by ip, user agent, host and secret", async () => {
    const now = new Date("2026-12-10T12:00:00Z");
    const base = (await cookielessIds("secret", input, now)).visitorId;
    expect((await cookielessIds("secret", { ...input, ip: "203.0.113.6" }, now)).visitorId).not.toBe(base);
    expect((await cookielessIds("secret", { ...input, userAgent: "Other" }, now)).visitorId).not.toBe(base);
    expect((await cookielessIds("secret", { ...input, host: "other.example" }, now)).visitorId).not.toBe(base);
    expect((await cookielessIds("other", input, now)).visitorId).not.toBe(base);
  });

  it("never contain the raw ip", async () => {
    const ids = await cookielessIds("secret", input, new Date());
    expect(JSON.stringify(ids)).not.toContain("203.0.113.5");
  });

  it("daily salt depends on the date only, not the time", async () => {
    expect(await dailySalt("s", new Date("2026-12-10T01:00:00Z"))).toBe(await dailySalt("s", new Date("2026-12-10T22:00:00Z")));
    expect(await dailySalt("s", new Date("2026-12-10T01:00:00Z"))).not.toBe(await dailySalt("s", new Date("2026-12-11T01:00:00Z")));
  });
});

describe("random and validation", () => {
  it("random ids are valid, unique and url-safe", () => {
    const a = randomId();
    expect(isValidId(a)).toBe(true);
    expect(a).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(randomId()).not.toBe(a);
  });

  it("rejects short, long and odd ids", () => {
    expect(isValidId("short")).toBe(false);
    expect(isValidId("x".repeat(65))).toBe(false);
    expect(isValidId("has space 123")).toBe(false);
    expect(isValidId(42)).toBe(false);
  });
});
