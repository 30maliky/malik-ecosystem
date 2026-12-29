import { describe, expect, it } from "vitest";
import { parseLocation } from "../src/core/router";
import { matchesShortcut } from "../src/core/shortcuts";

describe("core router & shortcuts hardening", () => {
  it("handles malformed percent-encoding in URL without throwing URIError", () => {
    window.history.replaceState(null, "", "/farsca/%E0%A4%A");
    expect(() => parseLocation()).not.toThrow();
    const parsed = parseLocation();
    expect(parsed.appId).toBe("farsca");
    expect(parsed.routeId).toBe("%E0%A4%A");
    window.history.replaceState(null, "", "/");
  });

  it("matches Ctrl+/ on Turkish Q keyboards where / requires Shift+7", () => {
    const trEvent = new KeyboardEvent("keydown", {
      key: "/",
      ctrlKey: true,
      shiftKey: true
    });
    expect(matchesShortcut(trEvent, ["Ctrl", "/"])).toBe(true);

    // Alphanumeric combos still enforce Shift strictly
    const shiftK = new KeyboardEvent("keydown", {
      key: "K",
      ctrlKey: true,
      shiftKey: true
    });
    expect(matchesShortcut(shiftK, ["Ctrl", "K"])).toBe(false);
    expect(matchesShortcut(shiftK, ["Ctrl", "Shift", "K"])).toBe(true);
  });
});
