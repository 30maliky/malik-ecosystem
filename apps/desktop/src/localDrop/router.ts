import type http from "node:http";
import { extractProvidedPin, pinsMatch } from "./auth";
import { API_FILE_PREFIX } from "./constants";
import { handleFileDownload } from "./downloads";
import { isPrivateLanIpv4, normalizeRemoteAddress } from "./network";
import { handleEventsStream } from "./sse";
import { state } from "./state";
import { publicItemsPayload, recordActiveClient } from "./status";
import { handleTextPush, handleUpload } from "./uploads";
import { buildMobileWebAppHtml } from "./webApp";

const MAX_PIN_ATTEMPTS = 5;
const PIN_LOCKOUT_MS = 5 * 60 * 1000;
const MAX_PIN_FAILURE_ENTRIES = 500;
const pinFailureMap = new Map<string, { count: number; lockedUntil: number; updatedAt: number }>();

function prunePinFailureMap(now: number): void {
  if (pinFailureMap.size < MAX_PIN_FAILURE_ENTRIES) return;
  for (const [key, value] of pinFailureMap) {
    if ((value.lockedUntil > 0 && value.lockedUntil <= now) || now - value.updatedAt > PIN_LOCKOUT_MS * 2) {
      pinFailureMap.delete(key);
    }
  }
}

function getClientIp(req: http.IncomingMessage): string {
  return normalizeRemoteAddress(req.socket?.remoteAddress) || "unknown";
}

function checkRateLimit(ip: string): { blocked: boolean; retryAfterSec?: number } {
  const entry = pinFailureMap.get(ip);
  if (!entry) return { blocked: false };
  const now = Date.now();
  if (entry.lockedUntil > now) {
    return { blocked: true, retryAfterSec: Math.ceil((entry.lockedUntil - now) / 1000) };
  }
  if (entry.lockedUntil > 0 && entry.lockedUntil <= now) {
    pinFailureMap.delete(ip);
  }
  return { blocked: false };
}

function recordPinFailure(ip: string): void {
  const now = Date.now();
  prunePinFailureMap(now);
  const entry = pinFailureMap.get(ip) ?? { count: 0, lockedUntil: 0, updatedAt: now };
  entry.count += 1;
  entry.updatedAt = now;
  if (entry.count >= MAX_PIN_ATTEMPTS) {
    entry.lockedUntil = now + PIN_LOCKOUT_MS;
  }
  pinFailureMap.set(ip, entry);
}

function clearPinFailures(ip: string): void {
  pinFailureMap.delete(ip);
}

function isAuthorized(req: http.IncomingMessage, urlObj: URL): boolean {
  const provided = extractProvidedPin(req.headers["x-malik-pin"], urlObj.searchParams.get("pin"));
  return pinsMatch(provided, state.pin);
}

function isAllowedCorsOrigin(origin: string | undefined, hostHeader: string): string | null {
  if (!origin) return null;
  try {
    const parsed = new URL(origin);
    // Allow same-origin LAN UI, Capacitor Android shell, and localhost Electron UI
    if (parsed.host === hostHeader) return origin;
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") return origin;
    if (isPrivateLanIpv4(parsed.hostname)) return origin;
    return null;
  } catch {
    return null;
  }
}

function setCorsHeaders(req: http.IncomingMessage, res: http.ServerResponse, hostHeader: string): void {
  const allowedOrigin = isAllowedCorsOrigin(req.headers.origin, hostHeader);
  if (allowedOrigin) {
    res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Malik-Pin, X-File-Name, X-Device-Name");
}

/** LAN HTTP sunucusunun ana yönlendiricisi. Genel uçlar: `/`, `/api/ping`; geri kalan `/api/*` PIN ister. */
export function handleHttpRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
  const host = req.headers.host || `127.0.0.1:${state.port}`;
  setCorsHeaders(req, res, host);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  let urlObj: URL;
  try {
    urlObj = new URL(req.url || "/", `http://${host}`);
  } catch {
    res.writeHead(400);
    res.end("Bad URL");
    return;
  }

  // 1. Mobil web arayüzü
  if (req.method === "GET" && (urlObj.pathname === "/" || urlObj.pathname === "/index.html")) {
    const html = buildMobileWebAppHtml();
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(html);
    return;
  }

  // 2. Ping (herkese açık sağlık kontrolü)
  if (req.method === "GET" && urlObj.pathname === "/api/ping") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, app: "MalikDrop" }));
    return;
  }

  // Kalan tüm uçlar 6 haneli PIN + rate-limit koruması gerektirir
  const clientIp = getClientIp(req);
  const limit = checkRateLimit(clientIp);
  if (limit.blocked) {
    res.writeHead(429, {
      "Content-Type": "application/json",
      "Retry-After": String(limit.retryAfterSec ?? 300)
    });
    res.end(JSON.stringify({ ok: false, error: "Çok fazla hatalı PIN denemesi. Lütfen bekleyin." }));
    return;
  }

  if (!isAuthorized(req, urlObj)) {
    recordPinFailure(clientIp);
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "Geçersiz PIN" }));
    return;
  }

  clearPinFailures(clientIp);
  recordActiveClient(req);

  // 3. Öğe listesi
  if (req.method === "GET" && urlObj.pathname === "/api/items") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ ok: true, items: publicItemsPayload() }));
    return;
  }

  // 4. SSE canlı akış
  if (req.method === "GET" && urlObj.pathname === "/api/events") {
    handleEventsStream(req, res);
    return;
  }

  // 5. Telefon -> PC dosya yükleme
  if (req.method === "POST" && urlObj.pathname === "/api/upload") {
    handleUpload(req, res, urlObj);
    return;
  }

  // 6. Telefon -> PC metin/link
  if (req.method === "POST" && urlObj.pathname === "/api/text") {
    handleTextPush(req, res);
    return;
  }

  // 7. PC -> Telefon dosya indirme
  if (req.method === "GET" && urlObj.pathname.startsWith(API_FILE_PREFIX)) {
    handleFileDownload(req, res, urlObj);
    return;
  }

  res.writeHead(404);
  res.end("Not Found");
}
