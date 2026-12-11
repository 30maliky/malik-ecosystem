import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { radius, themes } from "../dist/index.js";

describe("@malik/shared foundation", () => {
  it("exposes complete light and dark theme palettes", () => {
    assert.ok(themes.light.canvas);
    assert.ok(themes.light.dangerHover);
    assert.ok(themes.dark.canvas);
    assert.ok(themes.dark.dangerHover);
    assert.equal(themes.dark.successSoft, "rgba(79, 180, 129, 0.16)");
  });

  it("exposes design system radius scale", () => {
    assert.equal(radius.sm, 6);
    assert.equal(radius.md, 10);
    assert.equal(radius.lg, 14);
    assert.equal(radius.pill, 999);
  });
});
