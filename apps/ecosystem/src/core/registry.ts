import { getClientRuntime } from "../lib/runtime";
import type { EcosystemAppDefinition } from "./types";

interface AppManifestModule {
  default?: EcosystemAppDefinition;
}

/**
 * Zero-manual-registration auto-discovery:
 * Any folder created under `src/apps/<name>/manifest.tsx` exporting a default
 * `EcosystemAppDefinition` is automatically registered in the Hub Topbar and AppHost.
 */
const discoveredModules = import.meta.glob<AppManifestModule>("../apps/*/manifest.tsx", {
  eager: true
});

const registeredApps: EcosystemAppDefinition[] = (() => {
  const list: EcosystemAppDefinition[] = [];
  const seenIds = new Set<string>();

  for (const [filePath, mod] of Object.entries(discoveredModules)) {
    const def = mod.default;
    if (!def || !def.id) {
      console.warn(`[ecosystem] Skipping invalid app manifest at ${filePath}`);
      continue;
    }
    if (seenIds.has(def.id)) {
      console.warn(`[ecosystem] Duplicate app id "${def.id}" ignored at ${filePath}`);
      continue;
    }
    seenIds.add(def.id);
    list.push(def);
  }

  return list.sort((a, b) => {
    const orderDiff = (a.order ?? 100) - (b.order ?? 100);
    return orderDiff !== 0 ? orderDiff : a.name.localeCompare(b.name, "tr");
  });
})();

export function isAppDisabledOnRuntime(
  app: EcosystemAppDefinition,
  runtime = getClientRuntime()
): boolean {
  return Boolean(app.desktopOnly && runtime.kind === "web");
}

export function getAllApps(): EcosystemAppDefinition[] {
  if (getClientRuntime().kind === "mobile") {
    return registeredApps.filter((app) => !app.desktopOnly);
  }
  return registeredApps;
}

export function getAppById(appId: string | null): EcosystemAppDefinition | null {
  if (!appId) return null;
  const app = registeredApps.find((item) => item.id === appId) ?? null;
  if (app && app.desktopOnly && getClientRuntime().kind === "mobile") {
    return null;
  }
  return app;
}
