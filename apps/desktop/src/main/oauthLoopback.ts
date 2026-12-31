import crypto from "node:crypto";
import fs from "node:fs";
import type http from "node:http";
import path from "node:path";
import { app, shell } from "electron";

export interface ExternalOAuthResult {
  ok: boolean;
  idToken?: string;
  accessToken?: string;
  fallbackPopup?: boolean;
  error?: string;
}

interface PendingDesktopAuth {
  state: string;
  codeVerifier?: string;
  redirectUri?: string;
  clientId?: string;
  clientSecret?: string;
  resolve: (res: ExternalOAuthResult) => void;
  timer: NodeJS.Timeout;
}

let pendingDesktopAuth: PendingDesktopAuth | null = null;

function readOAuthFromEnvFile(filePath: string): { clientId: string; clientSecret: string } | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, "utf8");
    let clientId = "";
    let clientSecret = "";
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (k === "GOOGLE_DESKTOP_CLIENT_ID") clientId = v;
      else if (k === "GOOGLE_DESKTOP_CLIENT_SECRET") clientSecret = v;
    }
    if (clientId && clientSecret) return { clientId, clientSecret };
  } catch {
    // ignore unreadable env file
  }
  return null;
}

export function loadDesktopOAuthConfig(distDir: string): { clientId: string; clientSecret: string } | null {
  const envId = (process.env.GOOGLE_DESKTOP_CLIENT_ID || "").trim();
  const envSecret = (process.env.GOOGLE_DESKTOP_CLIENT_SECRET || "").trim();
  if (envId && envSecret) return { clientId: envId, clientSecret: envSecret };
  try {
    const cfgPath = path.join(distDir, "oauth-config.json");
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, "utf8")) as {
        clientId?: string;
        clientSecret?: string;
      };
      if (parsed.clientId?.trim() && parsed.clientSecret?.trim()) {
        return { clientId: parsed.clientId.trim(), clientSecret: parsed.clientSecret.trim() };
      }
    }
  } catch {
    // ignore malformed config
  }
  if (!app.isPackaged) {
    const localCandidates = [
      path.resolve(distDir, "..", ".env.local"),
      path.resolve(distDir, "..", "..", "..", ".env.local")
    ];
    for (const candidate of localCandidates) {
      const found = readOAuthFromEnvFile(candidate);
      if (found) return found;
    }
  }
  return null;
}

export function buildOAuthResultHtml(ok: boolean, message: string): string {
  const safeMsg = message.replace(/[<>&"]/g, "");
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"/><title>Malik Ecosystem</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#141413;color:#f3f3f0;font-family:Inter,-apple-system,Segoe UI,sans-serif;text-align:center}p{font-size:14px;color:#9b9b96}</style></head><body><div><h3 style="margin:0 0 8px;color:${ok ? "#ff9000" : "#ef4444"}">${ok ? "Giriş tamamlandı" : "Giriş başarısız"}</h3><p>${safeMsg}</p></div>${ok ? "<script>setTimeout(function(){try{window.close();}catch(e){}},350);</script>" : ""}</body></html>`;
}

export function handleOAuthCallbackRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  onComplete: () => void
): void {
  const hostHeader = String(req.headers.host || "");
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(hostHeader)) {
    res.statusCode = 403;
    res.end("Forbidden host");
    return;
  }
  let parsedCb: URL;
  try {
    parsedCb = new URL(req.url ?? "/", `http://${hostHeader}`);
  } catch {
    res.statusCode = 400;
    res.end("Bad OAuth callback URL");
    return;
  }
  const code = parsedCb.searchParams.get("code") || "";
  const state = parsedCb.searchParams.get("state") || "";
  const oauthErr = parsedCb.searchParams.get("error") || "";

  if (!pendingDesktopAuth || !state || state !== pendingDesktopAuth.state) {
    res.statusCode = 400;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(buildOAuthResultHtml(false, "Geçersiz veya süresi dolmuş oturum isteği."));
    return;
  }

  const pending = pendingDesktopAuth;
  pendingDesktopAuth = null;
  clearTimeout(pending.timer);

  if (oauthErr || !code) {
    pending.resolve({
      ok: false,
      error:
        oauthErr === "access_denied"
          ? "Google girişi iptal edildi."
          : `Google giriş hatası: ${oauthErr || "kod alınamadı"}`
    });
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(buildOAuthResultHtml(false, "Bu sekmeyi kapatıp uygulamaya dönebilirsin."));
    onComplete();
    return;
  }

  void (async () => {
    try {
      const tokenParams = new URLSearchParams({
        code,
        client_id: pending.clientId || "",
        client_secret: pending.clientSecret || "",
        redirect_uri: pending.redirectUri || "",
        grant_type: "authorization_code",
        code_verifier: pending.codeVerifier || ""
      });
      const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: tokenParams.toString()
      });
      const tokenJson = (await tokenResp.json()) as {
        id_token?: string;
        access_token?: string;
        error_description?: string;
        error?: string;
      };
      if (!tokenResp.ok || (!tokenJson.id_token && !tokenJson.access_token)) {
        pending.resolve({
          ok: false,
          error:
            tokenJson.error_description || tokenJson.error || "Google kimlik belirteci alınamadı."
        });
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(buildOAuthResultHtml(false, "Token doğrulanamadı. Bu sekmeyi kapatabilirsin."));
        onComplete();
        return;
      }
      pending.resolve({
        ok: true,
        idToken: tokenJson.id_token,
        accessToken: tokenJson.access_token
      });
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(
        buildOAuthResultHtml(true, "Malik Ecosystem'e yönlendiriliyorsun, bu sekmeyi kapatabilirsin.")
      );
      onComplete();
    } catch (err) {
      pending.resolve({
        ok: false,
        error: err instanceof Error ? err.message : "Google token değişimi başarısız oldu."
      });
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(buildOAuthResultHtml(false, "Bağlantı hatası. Bu sekmeyi kapatabilirsin."));
      onComplete();
    }
  })();
}

export async function startExternalGoogleOAuth(options: {
  distDir: string;
  localUiPort: number;
}): Promise<ExternalOAuthResult> {
  if (pendingDesktopAuth) {
    clearTimeout(pendingDesktopAuth.timer);
    pendingDesktopAuth.resolve({ ok: false, error: "Yeni giriş isteği başlatıldı." });
    pendingDesktopAuth = null;
  }

  const nonce = crypto.randomBytes(24).toString("hex");
  const oauthCfg = loadDesktopOAuthConfig(options.distDir);

  if (!oauthCfg) {
    return { ok: false, fallbackPopup: true };
  }

  // RFC 8252 Direct Loopback PKCE: opens accounts.google.com directly in the default browser
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
  const redirectUri = `http://127.0.0.1:${options.localUiPort}/__google_oauth_cb`;
  const googleAuthUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  googleAuthUrl.searchParams.set("client_id", oauthCfg.clientId);
  googleAuthUrl.searchParams.set("redirect_uri", redirectUri);
  googleAuthUrl.searchParams.set("response_type", "code");
  googleAuthUrl.searchParams.set("scope", "openid email profile");
  googleAuthUrl.searchParams.set("state", nonce);
  googleAuthUrl.searchParams.set("code_challenge", codeChallenge);
  googleAuthUrl.searchParams.set("code_challenge_method", "S256");
  googleAuthUrl.searchParams.set("prompt", "select_account");

  return new Promise<ExternalOAuthResult>((resolve) => {
    const timer = setTimeout(() => {
      if (pendingDesktopAuth?.state === nonce) {
        pendingDesktopAuth = null;
        resolve({ ok: false, error: "Tarayıcı girişi zaman aşımına uğradı." });
      }
    }, 180_000);

    pendingDesktopAuth = {
      state: nonce,
      codeVerifier,
      redirectUri,
      clientId: oauthCfg.clientId,
      clientSecret: oauthCfg.clientSecret,
      resolve,
      timer
    };
    void shell.openExternal(googleAuthUrl.toString());
  });
}
