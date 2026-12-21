import { afterEach, describe, expect, it } from "vitest";
import { getAllApps, getAppById, isAppDisabledOnRuntime } from "../src/core/registry";
import type { EcosystemAppDefinition } from "../src/core/types";

const manifestLoaders = import.meta.glob<{ default?: EcosystemAppDefinition }>(
  "../src/apps/*/manifest.tsx"
);

describe("Ecosystem hub auto-discovery and manifest contracts", () => {
  afterEach(() => {
    delete window.Capacitor;
    delete window.malikDesktop;
  });

  it("auto-discovers all expected hub manifests with unique IDs", async () => {
    const entries = Object.entries(manifestLoaders);
    expect(entries.length).toBeGreaterThanOrEqual(7);

    const ids = new Set<string>();
    for (const [path, loader] of entries) {
      const mod = await loader();
      expect(mod.default, `Manifest at ${path} must have a default export`).toBeDefined();
      const def = mod.default!;
      expect(ids.has(def.id), `Duplicate manifest id "${def.id}" at ${path}`).toBe(false);
      ids.add(def.id);
    }

    for (const expectedId of ["farsca", "gym", "macro", "downloader", "drop", "settings", "ui-kit"]) {
      expect(ids.has(expectedId), `Expected hub "${expectedId}" to be discovered`).toBe(true);
    }

    const apps = getAllApps();
    expect(apps).toHaveLength(ids.size);
  });

  it("enforces page and tool hub contracts on every manifest", () => {
    const apps = getAllApps();

    for (const app of apps) {
      expect(app.id.trim().length).toBeGreaterThan(0);
      expect(app.name.trim().length).toBeGreaterThan(0);
      expect(app.description.trim().length).toBeGreaterThan(0);
      expect(app.defaultRoute.trim().length).toBeGreaterThan(0);
      expect(app.icon).toBeTruthy();
      expect(typeof app.renderPage).toBe("function");

      const kind = app.kind ?? "page";
      expect(["page", "tool"]).toContain(kind);

      if (kind === "page") {
        expect(typeof app.preloadPages, `Page hub "${app.id}" must define preloadPages()`).toBe("function");
        expect(app.navSections.length, `Page hub "${app.id}" must define navSections`).toBeGreaterThan(0);

        const navItemIds = new Set<string>();
        const sectionIds = new Set<string>();
        for (const section of app.navSections) {
          expect(sectionIds.has(section.id), `Duplicate navSection "${section.id}" in "${app.id}"`).toBe(false);
          sectionIds.add(section.id);
          expect(section.label.trim().length).toBeGreaterThan(0);
          expect(section.items.length).toBeGreaterThan(0);

          for (const item of section.items) {
            expect(navItemIds.has(item.id), `Duplicate navItem "${item.id}" in "${app.id}"`).toBe(false);
            navItemIds.add(item.id);
            expect(item.label.trim().length).toBeGreaterThan(0);
            expect(item.description.trim().length).toBeGreaterThan(0);
          }
        }

        expect(
          navItemIds.has(app.defaultRoute),
          `Page hub "${app.id}" defaultRoute "${app.defaultRoute}" must exist in navSections`
        ).toBe(true);
      } else {
        expect(typeof app.renderModal, `Tool hub "${app.id}" must define renderModal()`).toBe("function");
        expect(typeof app.useToolStatus, `Tool hub "${app.id}" must define useToolStatus()`).toBe("function");
      }
    }
  });

  it("sorts discovered apps by order ascending", () => {
    const apps = getAllApps();
    const orders = apps.map((a) => a.order ?? 100);
    const sorted = [...orders].sort((a, b) => a - b);
    expect(orders).toEqual(sorted);
  });

  it("handles desktopOnly hubs correctly across web, desktop, and mobile runtimes", () => {
    const macro = getAppById("macro");
    expect(macro).not.toBeNull();
    expect(macro?.desktopOnly).toBe(true);

    expect(isAppDisabledOnRuntime(macro!, { kind: "web", label: "Web", detail: "Browser" })).toBe(true);
    expect(isAppDisabledOnRuntime(macro!, { kind: "desktop", label: "Desktop", detail: "Electron" })).toBe(false);

    const farsca = getAppById("farsca");
    expect(farsca).not.toBeNull();
    expect(isAppDisabledOnRuntime(farsca!, { kind: "web", label: "Web", detail: "Browser" })).toBe(false);

    // Simulate Capacitor native mobile runtime
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "android" };
    const mobileApps = getAllApps();
    expect(mobileApps.some((a) => a.desktopOnly)).toBe(false);
    expect(getAppById("macro")).toBeNull();
    expect(getAppById("farsca")).not.toBeNull();
  });

  it("returns null for empty or unknown app IDs", () => {
    expect(getAppById(null)).toBeNull();
    expect(getAppById("")).toBeNull();
    expect(getAppById("non-existent-hub")).toBeNull();
  });
});
