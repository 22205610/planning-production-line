import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/auth/redirect";

const site = "https://lineplan-eta.vercel.app";
const landsOn = (next: string) => new URL(safeNextPath(next), site).origin;

describe("safe redirect after sign-in", () => {
  it("keeps normal in-app paths, with query and hash", () => {
    expect(safeNextPath("/app/products")).toBe("/app/products");
    expect(safeNextPath("/app/schedule?product=1#mrp")).toBe("/app/schedule?product=1#mrp");
  });

  it("never leaves the site, whatever the trick", () => {
    const attacks = [
      "https://evil.com",
      "//evil.com",
      "///evil.com",
      "/\\evil.com",
      "/\t/evil.com",
      "/\n/evil.com",
      "/\r\n/evil.com",
      "/%09/evil.com".replace("%09", "\t"),
      "javascript:alert(1)",
      "/ /evil.com",
      "",
    ];
    for (const a of attacks) expect(landsOn(a), JSON.stringify(a)).toBe(site);
  });

  it("falls back to the dashboard for anything unsafe", () => {
    expect(safeNextPath("//evil.com")).toBe("/app");
    expect(safeNextPath("/\t/evil.com")).toBe("/app");
    expect(safeNextPath(null, "/reset-password")).toBe("/reset-password");
  });
});
