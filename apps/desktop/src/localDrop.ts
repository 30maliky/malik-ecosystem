import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { app, clipboard, dialog, ipcMain, shell, type BrowserWindow } from "electron";
import type { LocalDropItem, LocalDropStatus } from "@malik/shared";
import { getPreference, setPreference } from "./database";

const DEFAULT_PORT = 47831;
const PREF_PIN = "local-drop-pin";
const PREF_RECEIVE_DIR = "local-drop-receive-dir";

let server: http.Server | null = null;
let currentPort = DEFAULT_PORT;
let currentPin = "";
let receiveDir = "";
let items: LocalDropItem[] = [];
const sseClients = new Set<http.ServerResponse>();
const activeClientIps = new Map<string, number>();
let clientSweepTimer: ReturnType<typeof setInterval> | null = null;
let windowGetter: (() => BrowserWindow | null) | null = null;

const CLIENT_TTL_MS = 45_000;

function extractClientKey(req: http.IncomingMessage): string {
  const addr = req.socket?.remoteAddress || "unknown";
  return addr.replace(/^::ffff:/, "");
}

function recordActiveClient(req: http.IncomingMessage) {
  const key = extractClientKey(req);
  const prevCount = getConnectedClientCount();
  activeClientIps.set(key, Date.now());
  if (getConnectedClientCount() !== prevCount) {
    broadcastStatus();
  }
}

function pruneStaleClients(): boolean {
  const now = Date.now();
  let removed = false;
  for (const [ip, lastSeen] of activeClientIps.entries()) {
    if (now - lastSeen > CLIENT_TTL_MS) {
      activeClientIps.delete(ip);
      removed = true;
    }
  }
  return removed;
}

function getConnectedClientCount(): number {
  pruneStaleClients();
  return Math.max(sseClients.size, activeClientIps.size);
}

function isPrivateLanIpv4(addr: string): boolean {
  if (addr.startsWith("192.168.")) return true;
  if (addr.startsWith("10.")) return true;
  const parts = addr.split(".").map(Number);
  if (parts[0] === 172 && (parts[1] ?? 0) >= 16 && (parts[1] ?? 0) <= 31) return true;
  return false;
}

function isVirtualAdapterName(name: string): boolean {
  const low = name.toLowerCase();
  return (
    low.includes("vethernet") ||
    low.includes("wsl") ||
    low.includes("hyper-v") ||
    low.includes("virtualbox") ||
    low.includes("vmware") ||
    low.includes("docker") ||
    low.includes("tailscale") ||
    low.includes("zerotier") ||
    low.includes("loopback") ||
    low.includes("nord") ||
    low.includes("vpn")
  );
}

function detectLanIps(): string[] {
  const nets = os.networkInterfaces();
  const preferred: string[] = [];
  const fallback: string[] = [];

  for (const [ifaceName, list] of Object.entries(nets)) {
    if (!list) continue;
    const virt = isVirtualAdapterName(ifaceName);
    for (const info of list) {
      if (info.family !== "IPv4" || info.internal) continue;
      if (!isPrivateLanIpv4(info.address)) continue;
      if (virt) {
        fallback.push(info.address);
      } else if (info.address.startsWith("192.168.")) {
        preferred.unshift(info.address);
      } else {
        preferred.push(info.address);
      }
    }
  }
  return Array.from(new Set([...preferred, ...fallback]));
}

function ensureConfig() {
  if (!currentPin) {
    const savedPin = getPreference<string>(PREF_PIN);
    if (typeof savedPin === "string" && /^\d{6}$/.test(savedPin)) {
      currentPin = savedPin;
    } else {
      currentPin = String(crypto.randomInt(100000, 999999));
      setPreference(PREF_PIN, currentPin);
    }
  }
  if (!receiveDir) {
    const savedDir = getPreference<string>(PREF_RECEIVE_DIR);
    if (typeof savedDir === "string" && savedDir.trim()) {
      receiveDir = savedDir.trim();
    } else {
      receiveDir = path.join(app.getPath("downloads"), "MalikDrop");
    }
  }
}

function sanitizeFilename(raw: string): string {
  const base = path.basename(raw || "dosya").replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").trim();
  return base.length > 0 ? base.slice(0, 180) : `dosya-${Date.now()}`;
}

function resolveUniqueFilePath(dir: string, filename: string): { fullPath: string; finalName: string } {
  fs.mkdirSync(dir, { recursive: true });
  const clean = sanitizeFilename(filename);
  const ext = path.extname(clean);
  const stem = ext ? clean.slice(0, -ext.length) : clean;
  let candidate = clean;
  let fullPath = path.join(dir, candidate);
  let idx = 1;
  while (fs.existsSync(fullPath)) {
    candidate = `${stem} (${idx})${ext}`;
    fullPath = path.join(dir, candidate);
    idx += 1;
  }
  return { fullPath, finalName: candidate };
}

function guessMime(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".mp4": "video/mp4",
    ".mov": "video/quicktime",
    ".mkv": "video/x-matroska",
    ".webm": "video/webm",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".pdf": "application/pdf",
    ".zip": "application/zip",
    ".txt": "text/plain; charset=utf-8",
    ".json": "application/json",
    ".apk": "application/vnd.android.package-archive"
  };
  return map[ext] ?? "application/octet-stream";
}

function buildStatus(error?: string): LocalDropStatus {
  ensureConfig();
  const ips = detectLanIps();
  const primaryIp = ips[0] ?? null;
  const running = Boolean(server && server.listening);
  const url = running && primaryIp ? `http://${primaryIp}:${currentPort}/?pin=${currentPin}` : null;
  return {
    running,
    port: currentPort,
    ip: primaryIp,
    ips,
    url,
    pin: currentPin,
    receiveDir,
    items,
    connectedClients: getConnectedClientCount(),
    ...(error ? { error } : {})
  };
}

function publicItemsPayload() {
  return items.map(({ filePath: _fp, ...rest }) => rest);
}

function broadcastStatus() {
  const status = buildStatus();
  const win = windowGetter?.();
  if (win && !win.isDestroyed()) {
    win.webContents.send("drop:status", status);
  }
  const sseData = `data: ${JSON.stringify({ type: "items", items: publicItemsPayload() })}\n\n`;
  for (const res of Array.from(sseClients)) {
    try {
      res.write(sseData);
    } catch {
      sseClients.delete(res);
    }
  }
}

function isAuthorized(req: http.IncomingMessage, urlObj: URL): boolean {
  const qPin = urlObj.searchParams.get("pin");
  const hPin = req.headers["x-malik-pin"];
  const provided = typeof hPin === "string" ? hPin : qPin;
  return provided === currentPin;
}

function setCorsHeaders(res: http.ServerResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Malik-Pin, X-File-Name, X-Device-Name");
}

function buildMobileWebAppHtml(): string {
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover" />
<meta name="theme-color" content="#141413" />
<title>MalikDrop · Yerel Aktarım</title>
<style>
  :root{--bg:#141413;--surface:#1c1c1a;--elev:#232320;--border:rgba(255,255,255,.09);--text:#f4f4f1;--muted:#9a9992;--accent:#ff9000;--ok:#34d399;--err:#f87171}
  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif;padding:16px 14px 40px;max-width:640px;margin-inline:auto}
  .top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:16px}
  .brand{display:flex;align-items:center;gap:10px}
  .dot{width:10px;height:10px;border-radius:99px;background:var(--ok);flex-shrink:0}
  .dot.off{background:var(--err)}
  h1{margin:0;font-size:1.1rem;font-weight:700;letter-spacing:-.02em}
  .sub{font-size:.75rem;color:var(--muted)}
  .pill{font-size:.72rem;font-weight:600;padding:4px 10px;border-radius:99px;border:1px solid var(--border);background:var(--surface);color:var(--muted)}
  .card{border:1px solid var(--border);border-radius:14px;background:var(--surface);overflow:hidden;margin-bottom:12px}
  .card-h{padding:12px 14px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;font-size:.84rem;font-weight:650}
  .card-b{padding:14px}
  .drop{border:1.5px dashed rgba(255,144,0,.45);border-radius:12px;padding:24px 16px;text-align:center;background:rgba(255,144,0,.05);cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:6px}
  .drop strong{font-size:.92rem;color:var(--text)}
  .drop span{font-size:.76rem;color:var(--muted)}
  .prog-wrap{margin-top:12px;display:none;flex-direction:column;gap:6px}
  .prog-wrap.show{display:flex}
  .prog-meta{display:flex;justify-content:space-between;font-size:.74rem;color:var(--muted);font-variant-numeric:tabular-nums}
  .prog-track{height:6px;border-radius:99px;background:var(--elev);overflow:hidden}
  .prog-fill{height:100%;width:0%;background:var(--accent);transition:width .1s linear}
  .row{display:flex;gap:8px}
  input,textarea{width:100%;background:var(--elev);border:1px solid var(--border);border-radius:10px;color:var(--text);padding:10px 12px;font:inherit;font-size:.86rem;outline:none}
  input:focus,textarea:focus{border-color:var(--accent)}
  .btn{border:1px solid var(--border);background:var(--elev);color:var(--text);border-radius:10px;padding:9px 14px;font:inherit;font-size:.82rem;font-weight:650;cursor:pointer;white-space:nowrap}
  .btn-p{background:var(--accent);border-color:var(--accent);color:#141413}
  .btn:disabled{opacity:.5}
  .list{display:flex;flex-direction:column}
  .item{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-bottom:1px solid var(--border)}
  .item:last-child{border-bottom:none}
  .item-info{min-width:0;flex:1}
  .item-name{font-size:.86rem;font-weight:600;word-break:break-word}
  .item-meta{font-size:.72rem;color:var(--muted);margin-top:2px}
  .empty{padding:24px 14px;text-align:center;font-size:.8rem;color:var(--muted)}
  .auth-box{display:none;flex-direction:column;gap:10px}
  .auth-box.show{display:flex}
  .toast{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);background:var(--elev);border:1px solid var(--accent);color:var(--text);padding:9px 16px;border-radius:99px;font-size:.8rem;font-weight:600;opacity:0;pointer-events:none;transition:opacity .18s}
  .toast.show{opacity:1}
</style>
</head>
<body>
  <div class="top">
    <div class="brand">
      <span id="dot" class="dot"></span>
      <div>
        <h1>MalikDrop</h1>
        <div class="sub" id="statusTxt">Yerel Wi-Fi · İnternetsiz Tam Hız</div>
      </div>
    </div>
    <span class="pill" id="hostPill">LAN</span>
  </div>

  <div class="card auth-box" id="authCard">
    <div class="card-h">6 Haneli PIN Gir</div>
    <div class="card-b row">
      <input id="pinInput" inputmode="numeric" maxlength="6" placeholder="PC ekranındaki PIN" />
      <button class="btn btn-p" id="pinBtn">Bağlan</button>
    </div>
  </div>

  <div id="mainApp">
    <div class="card">
      <div class="card-h"><span>PC'ye Dosya Gönder</span><span class="sub">Sınırsız boyut</span></div>
      <div class="card-b">
        <input id="fileInput" type="file" multiple style="display:none" />
        <div class="drop" id="dropZone">
          <strong>Fotoğraf, Video veya Dosya Seç</strong>
          <span>Doğrudan Wi-Fi üzerinden PC'ye akar (internetsiz)</span>
        </div>
        <div class="prog-wrap" id="progWrap">
          <div class="prog-meta"><span id="progName">Gönderiliyor...</span><span id="progSpeed">0%</span></div>
          <div class="prog-track"><div class="prog-fill" id="progFill"></div></div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-h"><span>PC'ye Metin / Link Gönder</span></div>
      <div class="card-b row">
        <input id="textInput" placeholder="Link veya metin yapıştır..." />
        <button class="btn btn-p" id="sendTextBtn">Gönder</button>
      </div>
    </div>

    <div class="card">
      <div class="card-h"><span>Paylaşılanlar</span><span class="sub" id="countTxt">0 öğe</span></div>
      <div class="list" id="itemList"><div class="empty">Henüz dosya veya metin yok.</div></div>
    </div>
  </div>

  <div class="toast" id="toast"></div>

<script>
(() => {
  const qs = new URLSearchParams(location.search);
  let pin = qs.get("pin") || localStorage.getItem("malikdrop_pin") || "";
  if (qs.get("pin")) localStorage.setItem("malikdrop_pin", pin);

  const $ = (id) => document.getElementById(id);
  $("hostPill").textContent = location.host;

  function showToast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._tm);
    t._tm = setTimeout(() => t.classList.remove("show"), 2200);
  }

  function fmtSize(b) {
    if (!b) return "";
    if (b < 1024) return b + " B";
    if (b < 1048576) return (b / 1024).toFixed(1) + " KB";
    if (b < 1073741824) return (b / 1048576).toFixed(1) + " MB";
    return (b / 1073741824).toFixed(2) + " GB";
  }

  function renderItems(list) {
    $("countTxt").textContent = list.length + " öğe";
    const box = $("itemList");
    if (!list.length) {
      box.innerHTML = '<div class="empty">Henüz dosya veya metin yok.</div>';
      return;
    }
    box.innerHTML = "";
    for (const it of list) {
      const row = document.createElement("div");
      row.className = "item";
      const info = document.createElement("div");
      info.className = "item-info";
      const name = document.createElement("div");
      name.className = "item-name";
      name.textContent = it.kind === "text" ? (it.text || it.name) : it.name;
      const meta = document.createElement("div");
      meta.className = "item-meta";
      meta.textContent = (it.direction === "pc_to_device" ? "PC'den" : "Telefondan") + (it.sizeBytes ? " · " + fmtSize(it.sizeBytes) : "");
      info.appendChild(name);
      info.appendChild(meta);

      const act = document.createElement("button");
      act.className = "btn" + (it.direction === "pc_to_device" ? " btn-p" : "");
      if (it.kind === "text") {
        act.textContent = "Kopyala";
        act.onclick = async () => {
          try { await navigator.clipboard.writeText(it.text || ""); showToast("Panoya kopyalandı"); }
          catch { showToast("Kopyalanamadı"); }
        };
      } else {
        act.textContent = "İndir";
        act.onclick = () => {
          const a = document.createElement("a");
          a.href = "/api/file/" + encodeURIComponent(it.id) + "?pin=" + encodeURIComponent(pin);
          a.download = it.name;
          a.click();
        };
      }
      row.appendChild(info);
      row.appendChild(act);
      box.appendChild(row);
    }
  }

  let es = null;
  async function connect() {
    if (!pin) {
      $("authCard").classList.add("show");
      $("mainApp").style.display = "none";
      return;
    }
    try {
      const r = await fetch("/api/items?pin=" + encodeURIComponent(pin));
      if (r.status === 401) {
        $("authCard").classList.add("show");
        $("mainApp").style.display = "none";
        showToast("PIN hatalı");
        return;
      }
      const data = await r.json();
      $("authCard").classList.remove("show");
      $("mainApp").style.display = "block";
      $("dot").classList.remove("off");
      $("statusTxt").textContent = "Bağlı · Wi-Fi Tam Hız";
      renderItems(data.items || []);

      if (es) es.close();
      es = new EventSource("/api/events?pin=" + encodeURIComponent(pin));
      es.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "items") renderItems(msg.items || []);
        } catch {}
      };
      es.onerror = () => {
        $("dot").classList.add("off");
        $("statusTxt").textContent = "Yeniden bağlanıyor...";
      };
      es.onopen = () => {
        $("dot").classList.remove("off");
        $("statusTxt").textContent = "Bağlı · Wi-Fi Tam Hız";
      };
    } catch {
      $("dot").classList.add("off");
      $("statusTxt").textContent = "PC'ye ulaşılamıyor";
    }
  }

  $("pinBtn").onclick = () => {
    pin = ($("pinInput").value || "").trim();
    localStorage.setItem("malikdrop_pin", pin);
    connect();
  };

  async function uploadFiles(files) {
    const arr = Array.from(files || []);
    if (!arr.length) return;
    const wrap = $("progWrap");
    wrap.classList.add("show");

    for (let i = 0; i < arr.length; i++) {
      const f = arr[i];
      $("progName").textContent = "(" + (i + 1) + "/" + arr.length + ") " + f.name;
      $("progFill").style.width = "0%";
      $("progSpeed").textContent = "0%";

      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        const started = performance.now();
        xhr.open("POST", "/api/upload?pin=" + encodeURIComponent(pin) + "&name=" + encodeURIComponent(f.name));
        xhr.setRequestHeader("Content-Type", f.type || "application/octet-stream");
        xhr.upload.onprogress = (ev) => {
          if (!ev.lengthComputable) return;
          const pct = Math.round((ev.loaded / ev.total) * 100);
          const sec = Math.max(0.05, (performance.now() - started) / 1000);
          const mbps = (ev.loaded / 1048576 / sec).toFixed(1);
          $("progFill").style.width = pct + "%";
          $("progSpeed").textContent = pct + "% · " + mbps + " MB/s";
        };
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject());
        xhr.onerror = reject;
        xhr.send(f);
      }).catch(() => showToast("Gönderim başarısız: " + f.name));
    }

    wrap.classList.remove("show");
    showToast(arr.length + " dosya PC'ye aktarıldı");
  }

  $("dropZone").onclick = () => $("fileInput").click();
  $("fileInput").onchange = (e) => { uploadFiles(e.target.files); e.target.value = ""; };

  $("sendTextBtn").onclick = async () => {
    const txt = ($("textInput").value || "").trim();
    if (!txt) return;
    const res = await fetch("/api/text?pin=" + encodeURIComponent(pin), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: txt })
    });
    if (res.ok) {
      $("textInput").value = "";
      showToast("Metin PC'ye gönderildi");
    }
  };

  connect();
})();
</script>
</body>
</html>`;
}

function handleHttpRequest(req: http.IncomingMessage, res: http.ServerResponse) {
  setCorsHeaders(res);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const host = req.headers.host || `127.0.0.1:${currentPort}`;
  let urlObj: URL;
  try {
    urlObj = new URL(req.url || "/", `http://${host}`);
  } catch {
    res.writeHead(400);
    res.end("Bad URL");
    return;
  }

  // 1. Mobile Web App UI
  if (req.method === "GET" && (urlObj.pathname === "/" || urlObj.pathname === "/index.html")) {
    const html = buildMobileWebAppHtml();
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(html);
    return;
  }

  // 2. Ping (public health check)
  if (req.method === "GET" && urlObj.pathname === "/api/ping") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, app: "MalikDrop" }));
    return;
  }

  // All remaining /api/* endpoints require 6-digit PIN
  if (!isAuthorized(req, urlObj)) {
    res.writeHead(401, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "Geçersiz PIN" }));
    return;
  }

  recordActiveClient(req);

  // 3. List items
  if (req.method === "GET" && urlObj.pathname === "/api/items") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ ok: true, items: publicItemsPayload() }));
    return;
  }

  // 4. Server-Sent Events live stream
  if (req.method === "GET" && urlObj.pathname === "/api/events") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive"
    });
    res.write(`data: ${JSON.stringify({ type: "items", items: publicItemsPayload() })}\n\n`);
    sseClients.add(res);
    broadcastStatus();

    const heartbeat = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 20000);

    req.on("close", () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
      broadcastStatus();
    });
    return;
  }

  // 5. High-speed zero-RAM streaming upload (Phone -> PC)
  if (req.method === "POST" && urlObj.pathname === "/api/upload") {
    ensureConfig();
    const rawName = urlObj.searchParams.get("name") || String(req.headers["x-file-name"] || "dosya");
    const { fullPath, finalName } = resolveUniqueFilePath(receiveDir, rawName);
    const out = fs.createWriteStream(fullPath);
    let receivedBytes = 0;

    req.on("data", (chunk: Buffer) => {
      receivedBytes += chunk.length;
    });

    req.pipe(out);

    out.on("finish", () => {
      const item: LocalDropItem = {
        id: `drop-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
        kind: "file",
        direction: "device_to_pc",
        name: finalName,
        sizeBytes: receivedBytes,
        mimeType: guessMime(fullPath),
        filePath: fullPath,
        createdAt: new Date().toISOString(),
        fromDevice: "Telefon / LAN"
      };
      items = [item, ...items].slice(0, 100);
      broadcastStatus();
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, id: item.id, name: finalName, sizeBytes: receivedBytes }));
    });

    out.on("error", () => {
      fs.unlink(fullPath, () => undefined);
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "Dosya yazılamadı" }));
      }
    });
    return;
  }

  // 6. Instant text / link push (Phone -> PC)
  if (req.method === "POST" && urlObj.pathname === "/api/text") {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (c: Buffer) => {
      total += c.length;
      if (total <= 512 * 1024) chunks.push(c);
    });
    req.on("end", () => {
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf-8")) as { text?: string };
        const text = (body.text || "").trim();
        if (!text) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: false, error: "Boş metin" }));
          return;
        }
        const item: LocalDropItem = {
          id: `txt-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
          kind: "text",
          direction: "device_to_pc",
          name: text.slice(0, 60),
          text,
          createdAt: new Date().toISOString(),
          fromDevice: "Telefon / LAN"
        };
        items = [item, ...items].slice(0, 100);
        broadcastStatus();
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, id: item.id }));
      } catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "Geçersiz JSON" }));
      }
    });
    return;
  }

  // 7. High-speed streaming file download (PC -> Phone) with Range support
  if (req.method === "GET" && urlObj.pathname.startsWith("/api/file/")) {
    const id = decodeURIComponent(urlObj.pathname.slice("/api/file/".length));
    const item = items.find((i) => i.id === id && i.kind === "file" && i.filePath);
    if (!item || !item.filePath || !fs.existsSync(item.filePath)) {
      res.writeHead(404);
      res.end("Dosya bulunamadı");
      return;
    }

    const stat = fs.statSync(item.filePath);
    const mime = item.mimeType || guessMime(item.filePath);
    const encodedName = encodeURIComponent(item.name);
    const range = req.headers.range;

    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      const start = m && m[1] ? Number(m[1]) : 0;
      const end = m && m[2] ? Math.min(Number(m[2]), stat.size - 1) : stat.size - 1;
      if (start >= stat.size || start > end) {
        res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        "Content-Type": mime,
        "Content-Length": end - start + 1,
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Accept-Ranges": "bytes",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodedName}`
      });
      fs.createReadStream(item.filePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      "Content-Type": mime,
      "Content-Length": stat.size,
      "Accept-Ranges": "bytes",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodedName}`
    });
    fs.createReadStream(item.filePath).pipe(res);
    return;
  }

  res.writeHead(404);
  res.end("Not Found");
}

function listenOnAvailablePort(srv: http.Server, startPort: number): Promise<number> {
  return new Promise((resolve, reject) => {
    let attempt = startPort;
    const tryListen = () => {
      srv.once("error", (err: NodeJS.ErrnoException) => {
        if (err.code === "EADDRINUSE" && attempt < startPort + 15) {
          attempt += 1;
          tryListen();
        } else {
          reject(err);
        }
      });
      srv.listen(attempt, "0.0.0.0", () => {
        resolve(attempt);
      });
    };
    tryListen();
  });
}

export async function startLocalDropServer(): Promise<LocalDropStatus> {
  ensureConfig();
  if (server && server.listening) {
    return buildStatus();
  }

  const srv = http.createServer(handleHttpRequest);
  srv.requestTimeout = 0;
  srv.headersTimeout = 0;

  try {
    currentPort = await listenOnAvailablePort(srv, DEFAULT_PORT);
    server = srv;
    if (!clientSweepTimer) {
      clientSweepTimer = setInterval(() => {
        if (pruneStaleClients()) broadcastStatus();
      }, 10_000);
    }
    broadcastStatus();
    return buildStatus();
  } catch (err) {
    return buildStatus(err instanceof Error ? err.message : "Yerel sunucu başlatılamadı.");
  }
}

export async function stopLocalDropServer(): Promise<LocalDropStatus> {
  if (clientSweepTimer) {
    clearInterval(clientSweepTimer);
    clientSweepTimer = null;
  }
  activeClientIps.clear();
  for (const res of Array.from(sseClients)) {
    try {
      res.end();
    } catch {
      // ignore
    }
  }
  sseClients.clear();

  if (server) {
    const srv = server;
    server = null;
    if (typeof srv.closeAllConnections === "function") {
      srv.closeAllConnections();
    }
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
  broadcastStatus();
  return buildStatus();
}

export function registerLocalDropIpc(getWindow: () => BrowserWindow | null): void {
  windowGetter = getWindow;

  ipcMain.handle("drop:getStatus", () => buildStatus());
  ipcMain.handle("drop:start", () => startLocalDropServer());
  ipcMain.handle("drop:stop", () => stopLocalDropServer());

  ipcMain.handle("drop:addFiles", async (_event, filePaths?: string[]) => {
    let chosen: string[] = Array.isArray(filePaths) ? filePaths.filter((p) => typeof p === "string") : [];
    if (chosen.length === 0) {
      const win = getWindow();
      const res = win
        ? await dialog.showOpenDialog(win, {
            title: "Telefona Gönderilecek Dosyaları Seç",
            properties: ["openFile", "multiSelections"]
          })
        : await dialog.showOpenDialog({
            title: "Telefona Gönderilecek Dosyaları Seç",
            properties: ["openFile", "multiSelections"]
          });
      if (res.canceled) return buildStatus();
      chosen = res.filePaths;
    }

    for (const fp of chosen) {
      try {
        const stat = fs.statSync(fp);
        if (!stat.isFile()) continue;
        const item: LocalDropItem = {
          id: `pc-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
          kind: "file",
          direction: "pc_to_device",
          name: path.basename(fp),
          sizeBytes: stat.size,
          mimeType: guessMime(fp),
          filePath: fp,
          createdAt: new Date().toISOString(),
          fromDevice: "PC"
        };
        items = [item, ...items].slice(0, 100);
      } catch {
        // skip unreadable file
      }
    }
    broadcastStatus();
    return buildStatus();
  });

  ipcMain.handle("drop:sendText", (_event, text: string) => {
    const trimmed = String(text || "").trim();
    if (!trimmed) return buildStatus();
    const item: LocalDropItem = {
      id: `pctxt-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
      kind: "text",
      direction: "pc_to_device",
      name: trimmed.slice(0, 60),
      text: trimmed,
      createdAt: new Date().toISOString(),
      fromDevice: "PC"
    };
    items = [item, ...items].slice(0, 100);
    broadcastStatus();
    return buildStatus();
  });

  ipcMain.handle("drop:copyText", (_event, text: string) => {
    clipboard.writeText(String(text || ""));
    return true;
  });

  ipcMain.handle("drop:removeItem", (_event, id: string) => {
    items = items.filter((i) => i.id !== id);
    broadcastStatus();
    return buildStatus();
  });

  ipcMain.handle("drop:clearItems", () => {
    items = [];
    broadcastStatus();
    return buildStatus();
  });

  ipcMain.handle("drop:chooseReceiveDir", async () => {
    const win = getWindow();
    const res = win
      ? await dialog.showOpenDialog(win, {
          title: "Gelen Dosyaların Kaydedileceği Klasör",
          properties: ["openDirectory", "createDirectory"]
        })
      : await dialog.showOpenDialog({
          title: "Gelen Dosyaların Kaydedileceği Klasör",
          properties: ["openDirectory", "createDirectory"]
        });
    if (!res.canceled && res.filePaths[0]) {
      receiveDir = res.filePaths[0];
      setPreference(PREF_RECEIVE_DIR, receiveDir);
      broadcastStatus();
    }
    return buildStatus();
  });

  ipcMain.handle("drop:openReceiveDir", async () => {
    ensureConfig();
    fs.mkdirSync(receiveDir, { recursive: true });
    await shell.openPath(receiveDir);
    return true;
  });

  ipcMain.handle("drop:showInFolder", (_event, filePath: string) => {
    if (filePath && fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
      return true;
    }
    return false;
  });
}
