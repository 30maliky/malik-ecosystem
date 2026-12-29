/**
 * Zero-dependency URL Router for Malik Ecosystem.
 * - On HTTP/HTTPS (dev server & web): uses clean History API paths (`/`, `/ui-kit/overview`).
 * - On file:// (packaged Electron without address bar): safely uses hash fallback.
 */

export interface ParsedLocation {
  appId: string | null;
  routeId: string | null;
}

const isFileProtocol = () =>
  typeof window !== "undefined" && window.location.protocol === "file:";

export function parseLocation(): ParsedLocation {
  const raw = isFileProtocol()
    ? window.location.hash.replace(/^#\/?/, "")
    : window.location.pathname.replace(/^\/+/, "");

  const cleaned = raw.trim();
  if (!cleaned) {
    return { appId: null, routeId: null };
  }

  const parts = cleaned
    .split("/")
    .filter(Boolean)
    .map((p) => {
      try {
        return decodeURIComponent(p);
      } catch {
        return p;
      }
    });
  return {
    appId: parts[0] ?? null,
    routeId: parts[1] ?? null
  };
}

export function buildUrl(appId: string | null, routeId?: string | null): string {
  if (isFileProtocol()) {
    if (!appId) return "";
    if (!routeId) return `#/${encodeURIComponent(appId)}`;
    return `#/${encodeURIComponent(appId)}/${encodeURIComponent(routeId)}`;
  }

  if (!appId) return "/";
  if (!routeId) return `/${encodeURIComponent(appId)}`;
  return `/${encodeURIComponent(appId)}/${encodeURIComponent(routeId)}`;
}

export function navigateTo(appId: string | null, routeId?: string | null, replace = false): void {
  const target = buildUrl(appId, routeId);

  if (isFileProtocol()) {
    if (window.location.hash === target) return;
    if (replace) {
      window.history.replaceState(null, "", target || window.location.pathname);
    } else if (!target) {
      window.history.pushState(null, "", window.location.pathname);
    } else {
      window.location.hash = target;
    }
    return;
  }

  if (window.location.pathname === target && !window.location.hash) return;
  if (replace) {
    window.history.replaceState(null, "", target);
  } else {
    window.history.pushState(null, "", target);
  }
}

export function subscribeLocation(onChange: (loc: ParsedLocation) => void): () => void {
  const handler = () => onChange(parseLocation());
  window.addEventListener("popstate", handler);
  window.addEventListener("hashchange", handler);
  return () => {
    window.removeEventListener("popstate", handler);
    window.removeEventListener("hashchange", handler);
  };
}
