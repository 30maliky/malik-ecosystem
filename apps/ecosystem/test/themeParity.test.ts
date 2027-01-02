import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  applyThemeCssVars,
  darkTheme,
  getThemeCssVars,
  lightTheme,
  THEME_CSS_VAR_MAP
} from "@malik/shared";

function extractCssBlockVars(css: string, selectorRegex: RegExp): Record<string, string> {
  const match = css.match(selectorRegex);
  if (!match) return {};
  const body = match[1] ?? "";
  const vars: Record<string, string> = {};
  for (const line of body.split("\n")) {
    const m = line.match(/^\s*(--[a-z0-9-]+)\s*:\s*([^;]+);/i);
    if (m) vars[m[1]!] = m[2]!.trim();
  }
  return vars;
}

describe("Single-source-of-truth theme system", () => {
  it("defines identical complete token sets for light and dark palettes", () => {
    const lightKeys = Object.keys(lightTheme).sort();
    const darkKeys = Object.keys(darkTheme).sort();
    const mapKeys = Object.keys(THEME_CSS_VAR_MAP).sort();
    expect(lightKeys).toEqual(darkKeys);
    expect(lightKeys).toEqual(mapKeys);
  });

  it("keeps apps/ecosystem/src/styles.css 100% synced with @malik/shared palettes", () => {
    const cssPath = path.resolve(__dirname, "../src/styles.css");
    const css = fs.readFileSync(cssPath, "utf8");

    const lightCssVars = extractCssBlockVars(css, /\[data-theme="light"\]\s*\{([\s\S]*?)\}/);
    const darkCssVars = extractCssBlockVars(css, /\[data-theme="dark"\]\s*\{([\s\S]*?)\}/);

    const expectedLight = getThemeCssVars("light");
    const expectedDark = getThemeCssVars("dark");

    for (const [varName, value] of Object.entries(expectedLight)) {
      expect(lightCssVars[varName], `light ${varName}`).toBe(value);
    }
    for (const [varName, value] of Object.entries(expectedDark)) {
      expect(darkCssVars[varName], `dark ${varName}`).toBe(value);
    }
  });

  it("applies every CSS variable and color-scheme onto target element", () => {
    const applied: Record<string, string> = {};
    const fakeEl = {
      style: {
        setProperty(name: string, value: string) {
          applied[name] = value;
        }
      }
    };

    applyThemeCssVars("light", fakeEl);
    expect(applied["color-scheme"]).toBe("light");
    expect(applied["--canvas"]).toBe(lightTheme.canvas);
    expect(applied["--surface-subtle"]).toBe(lightTheme.surfaceSubtle);
    expect(applied["--accent-border"]).toBe(lightTheme.accentBorder);
    expect(applied["--danger-border"]).toBe(lightTheme.dangerBorder);

    applyThemeCssVars("dark", fakeEl);
    expect(applied["color-scheme"]).toBe("dark");
    expect(applied["--canvas"]).toBe(darkTheme.canvas);
  });
});
