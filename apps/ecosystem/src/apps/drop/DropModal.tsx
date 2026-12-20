import { useEffect, useMemo, useRef, useState } from "react";
import {
  Copy,
  Download,
  FileText,
  FolderOpen,
  Paperclip,
  Power,
  RefreshCw,
  Send,
  Trash2,
  Upload,
  Wifi
} from "lucide-react";
import type { LocalDropItem } from "@malik/shared";
import { Badge, Button, Input, Modal, Progress, useToast } from "@malik/ui";
import type { ToolModalProps } from "../../core/types";
import { generateQrMatrix } from "./qrCode";
import { dropActions, useDropStore } from "./store";
import "./drop.css";

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${(bytes / 1073741824).toFixed(2)} GB`;
}

function QrSvg({ value }: { value: string }) {
  const matrix = useMemo(() => generateQrMatrix(value), [value]);
  if (!matrix) return null;
  const n = matrix.length;
  const pad = 2;
  const total = n + pad * 2;
  return (
    <svg
      viewBox={`0 0 ${total} ${total}`}
      className="drop-qr-svg"
      role="img"
      aria-label="Yerel aktarım QR kodu"
      shapeRendering="crispEdges"
    >
      <rect width={total} height={total} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <rect key={`${r}-${c}`} x={c + pad} y={r + pad} width={1} height={1} fill="#141413" />
          ) : null
        )
      )}
    </svg>
  );
}

export function DropModal({ open, onClose }: ToolModalProps) {
  const { status, savedEndpoint, loading } = useDropStore();
  const { toast } = useToast();
  const isDesktop = Boolean(typeof window !== "undefined" && window.malikDesktop?.drop);

  // Desktop state
  const [textDraft, setTextDraft] = useState("");

  // Mobile in-app LAN client state (100% inside the app — zero external browser redirect)
  const [manualOpen, setManualOpen] = useState(false);
  const [manualIp, setManualIp] = useState("");
  const [manualPin, setManualPin] = useState("");
  const [mobileConnected, setMobileConnected] = useState(false);
  const [mobileError, setMobileError] = useState<string | null>(null);
  const [mobileItems, setMobileItems] = useState<LocalDropItem[]>([]);
  const [mobileTextDraft, setMobileTextDraft] = useState("");
  const [uploadProgress, setUploadProgress] = useState<{
    name: string;
    percent: number;
    speed: string;
  } | null>(null);
  const mobileFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (savedEndpoint) {
      setManualIp(savedEndpoint.ip);
      setManualPin(savedEndpoint.pin);
    }
  }, [savedEndpoint?.ip, savedEndpoint?.pin]);

  const activeBaseUrl = useMemo(() => {
    const ip = (manualIp || savedEndpoint?.ip || "").trim();
    const port = savedEndpoint?.port || 47831;
    if (!ip) return null;
    return `http://${ip}:${port}`;
  }, [manualIp, savedEndpoint]);

  const activePin = (manualPin || savedEndpoint?.pin || "").trim();

  async function refreshMobileLan() {
    if (!activeBaseUrl || !activePin) {
      setMobileConnected(false);
      return;
    }
    try {
      const res = await fetch(`${activeBaseUrl}/api/items?pin=${encodeURIComponent(activePin)}`, {
        cache: "no-store"
      });
      if (res.status === 401) {
        setMobileConnected(false);
        setMobileError("PIN hatalı. PC ekranındaki 6 haneli PIN'i gir.");
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { items?: LocalDropItem[] };
      setMobileConnected(true);
      setMobileError(null);
      setMobileItems(Array.isArray(data.items) ? data.items : []);
    } catch {
      setMobileConnected(false);
      setMobileError("PC'ye aynı Wi-Fi üzerinden ulaşılamadı. PC'de Yerel Aktarım'ın açık olduğundan emin ol.");
    }
  }

  // Live in-app polling + SSE for Mobile when modal is open
  useEffect(() => {
    if (!open || isDesktop || !activeBaseUrl || !activePin) return;
    let alive = true;
    void refreshMobileLan();

    const pollId = window.setInterval(() => {
      if (alive) void refreshMobileLan();
    }, 3000);

    let es: EventSource | null = null;
    try {
      es = new EventSource(`${activeBaseUrl}/api/events?pin=${encodeURIComponent(activePin)}`);
      es.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as { type?: string; items?: LocalDropItem[] };
          if (msg.type === "items" && Array.isArray(msg.items) && alive) {
            setMobileConnected(true);
            setMobileError(null);
            setMobileItems(msg.items);
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // polling handles fallback
    }

    return () => {
      alive = false;
      window.clearInterval(pollId);
      if (es) es.close();
    };
  }, [open, isDesktop, activeBaseUrl, activePin]);

  async function handleToggleDesktopServer() {
    if (status?.running) {
      await dropActions.stop();
    } else {
      await dropActions.start();
    }
  }

  async function handleCopyUrl() {
    if (!status?.url) return;
    await dropActions.copyText(status.url);
    toast({ variant: "success", title: "Bağlantı kopyalandı" });
  }

  async function handleSendTextDesktop() {
    const t = textDraft.trim();
    if (!t) return;
    await dropActions.sendText(t);
    setTextDraft("");
    toast({ variant: "success", title: "Metin paylaşıldı" });
  }

  async function handleMobileSendText() {
    const t = mobileTextDraft.trim();
    if (!t || !activeBaseUrl || !activePin) return;
    try {
      const res = await fetch(`${activeBaseUrl}/api/text?pin=${encodeURIComponent(activePin)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: t })
      });
      if (!res.ok) throw new Error();
      setMobileTextDraft("");
      toast({ variant: "success", title: "Metin PC'ye gönderildi" });
      void refreshMobileLan();
    } catch {
      toast({ variant: "danger", title: "Metin gönderilemedi" });
    }
  }

  async function handleMobileUploadFiles(fileList: FileList | null) {
    const files = Array.from(fileList ?? []);
    if (!files.length || !activeBaseUrl || !activePin) return;

    let okCount = 0;
    for (let i = 0; i < files.length; i++) {
      const f = files[i]!;
      setUploadProgress({
        name: files.length > 1 ? `(${i + 1}/${files.length}) ${f.name}` : f.name,
        percent: 0,
        speed: "0 MB/s"
      });

      const ok = await new Promise<boolean>((resolve) => {
        const xhr = new XMLHttpRequest();
        const started = performance.now();
        xhr.open(
          "POST",
          `${activeBaseUrl}/api/upload?pin=${encodeURIComponent(activePin)}&name=${encodeURIComponent(f.name)}`
        );
        xhr.setRequestHeader("Content-Type", f.type || "application/octet-stream");
        xhr.upload.onprogress = (ev) => {
          if (!ev.lengthComputable) return;
          const pct = Math.round((ev.loaded / ev.total) * 100);
          const sec = Math.max(0.05, (performance.now() - started) / 1000);
          const mbps = (ev.loaded / 1048576 / sec).toFixed(1);
          setUploadProgress({
            name: files.length > 1 ? `(${i + 1}/${files.length}) ${f.name}` : f.name,
            percent: pct,
            speed: `${mbps} MB/s`
          });
        };
        xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
        xhr.onerror = () => resolve(false);
        xhr.send(f);
      });

      if (ok) okCount += 1;
    }

    setUploadProgress(null);
    if (okCount > 0) {
      toast({ variant: "success", title: `${okCount} dosya PC'ye aktarıldı` });
      void refreshMobileLan();
    } else {
      toast({ variant: "danger", title: "Dosya gönderilemedi" });
    }
  }

  async function handleMobileSaveEndpoint() {
    if (!manualIp.trim() || !manualPin.trim()) return;
    await dropActions.saveManualEndpoint(manualIp, savedEndpoint?.port || 47831, manualPin);
    setManualOpen(false);
    void refreshMobileLan();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Yerel Aktarım"
      icon={<Wifi size={16} />}
      maxWidth={540}
    >
      {isDesktop ? (
        <div className="drop-stack">
          {/* Server Toggle Bar */}
          <div className="drop-status-bar">
            <div className="drop-status-left">
              <span className={`drop-dot ${status?.running ? "is-on" : ""}`} />
              <div>
                <div className="drop-status-title">
                  {status?.running ? "Yerel Wi-Fi Sunucusu Aktif" : "Yerel Sunucu Kapalı"}
                </div>
                <div className="drop-status-sub">
                  {status?.running
                    ? `${status.connectedClients} bağlı cihaz · İnternetsiz tam Wi-Fi hızı`
                    : "Başlattığında aynı Wi-Fi'daki cihazlarla anında dosya/metin paylaş."}
                </div>
              </div>
            </div>
            <Button
              variant={status?.running ? "secondary" : "primary"}
              size="sm"
              leftIcon={<Power size={13} />}
              disabled={loading}
              onClick={() => void handleToggleDesktopServer()}
            >
              {status?.running ? "Durdur" : "Başlat"}
            </Button>
          </div>

          {/* QR Code & LAN Connection Details */}
          {status?.running && status.url && (
            <div className="drop-connect-card">
              <div className="drop-qr-box">
                <QrSvg value={status.url} />
              </div>
              <div className="drop-connect-info">
                <span className="drop-connect-lbl">AYNI WI-FI'DAN BAĞLAN (İNTERNETSİZ)</span>
                <div className="drop-url-line">
                  http://{status.ip}:{status.port}
                </div>
                <div className="drop-pin-row">
                  <span className="drop-connect-lbl">PIN</span>
                  <span className="drop-pin-code">{status.pin}</span>
                  <Badge variant="success">LAN</Badge>
                </div>
                <div className="drop-connect-actions">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Copy size={12} />}
                    onClick={() => void handleCopyUrl()}
                  >
                    URL Kopyala
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<FolderOpen size={12} />}
                    onClick={() => void dropActions.openReceiveDir()}
                  >
                    Gelen Klasörü
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Send File or Text from PC */}
          {status?.running && (
            <>
              <div className="drop-send-row">
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Upload size={13} />}
                  onClick={() => void dropActions.addFiles()}
                >
                  Dosya Seç
                </Button>
                <div className="drop-send-input">
                  <Input
                    value={textDraft}
                    onChange={(e) => setTextDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleSendTextDesktop();
                    }}
                    placeholder="Telefona link veya metin gönder..."
                  />
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Send size={13} />}
                  disabled={!textDraft.trim()}
                  onClick={() => void handleSendTextDesktop()}
                >
                  Gönder
                </Button>
              </div>

              {/* Live Transfer Feed */}
              <div className="drop-feed">
                <div className="drop-feed-head">
                  <span>AKTARIM AKIŞI ({status.items.length})</span>
                  {status.items.length > 0 && (
                    <Button variant="ghost" size="sm" onClick={() => void dropActions.clearItems()}>
                      Temizle
                    </Button>
                  )}
                </div>
                <div className="drop-feed-list">
                  {status.items.length === 0 ? (
                    <div className="drop-empty">
                      Telefonundan MalikDrop'u aç veya yukarıdan dosya/metin ekle.
                    </div>
                  ) : (
                    status.items.map((item) => (
                      <div key={item.id} className="drop-item">
                        <div className="drop-item-left">
                          <div className="drop-item-ico">
                            {item.kind === "text" ? (
                              <FileText size={14} />
                            ) : (
                              <Paperclip size={14} />
                            )}
                          </div>
                          <div className="drop-item-copy">
                            <span className="drop-item-name">
                              {item.kind === "text" ? item.text : item.name}
                            </span>
                            <span className="drop-item-meta">
                              {item.direction === "device_to_pc"
                                ? "Telefondan geldi"
                                : "PC'den paylaşıldı"}
                              {item.sizeBytes ? ` · ${formatSize(item.sizeBytes)}` : ""}
                            </span>
                          </div>
                        </div>
                        <div className="drop-item-actions">
                          {item.kind === "text" && item.text ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                void dropActions.copyText(item.text!);
                                toast({ variant: "success", title: "Panoya kopyalandı" });
                              }}
                              aria-label="Kopyala"
                            >
                              <Copy size={13} />
                            </Button>
                          ) : item.filePath ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void dropActions.showInFolder(item.filePath!)}
                              aria-label="Klasörde göster"
                            >
                              <FolderOpen size={13} />
                            </Button>
                          ) : null}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void dropActions.removeItem(item.id)}
                            aria-label="Kaldır"
                          >
                            <Trash2 size={13} />
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      ) : (
        /* Ultra-Clean Mobile / Web LAN Transfer UI */
        <div className="drop-stack">
          <input
            ref={mobileFileInputRef}
            type="file"
            multiple
            style={{ display: "none" }}
            onChange={(e) => {
              void handleMobileUploadFiles(e.target.files);
              e.target.value = "";
            }}
          />

          <div className="drop-mob-top">
            <div className="drop-status-left">
              <span className={`drop-dot ${mobileConnected ? "is-on" : ""}`} />
              <div>
                <div className="drop-status-title">
                  {mobileConnected
                    ? `Bağlı · ${manualIp || savedEndpoint?.ip}`
                    : savedEndpoint
                      ? `PC · ${savedEndpoint.ip}`
                      : "PC Bulunamadı"}
                </div>
                <div className="drop-status-sub">
                  {mobileConnected
                    ? "Aynı Wi-Fi · İnternetsiz tam hız"
                    : "Aynı Wi-Fi üzerinden doğrudan aktarım"}
                </div>
              </div>
            </div>
            <div className="drop-item-actions">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void refreshMobileLan()}
                aria-label="Yeniden bağlan"
              >
                <RefreshCw size={13} />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setManualOpen((v) => !v)}
              >
                {manualOpen ? "Gizle" : "Ayarla"}
              </Button>
            </div>
          </div>

          {manualOpen && (
            <div className="drop-manual-box">
              <div className="drop-manual-grid">
                <Input
                  value={manualIp}
                  onChange={(e) => setManualIp(e.target.value)}
                  placeholder="PC IP (192.168.1.x)"
                />
                <Input
                  value={manualPin}
                  onChange={(e) => setManualPin(e.target.value)}
                  placeholder="PIN"
                  maxLength={6}
                />
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => void handleMobileSaveEndpoint()}
              >
                Bağlan
              </Button>
            </div>
          )}

          {mobileConnected ? (
            <>
              <button
                type="button"
                className="drop-upload-zone"
                onClick={() => mobileFileInputRef.current?.click()}
              >
                <Upload size={18} />
                <strong>Dosya, Fotoğraf veya Video Gönder</strong>
                <span>Sınırsız boyut · İnternetsiz tam Wi-Fi hızı</span>
              </button>

              {uploadProgress && (
                <div className="drop-prog-box">
                  <div className="drop-prog-meta">
                    <span>{uploadProgress.name}</span>
                    <span>
                      %{uploadProgress.percent} · {uploadProgress.speed}
                    </span>
                  </div>
                  <Progress value={uploadProgress.percent} variant="accent" size="sm" />
                </div>
              )}

              <div className="drop-send-row">
                <div className="drop-send-input">
                  <Input
                    value={mobileTextDraft}
                    onChange={(e) => setMobileTextDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void handleMobileSendText();
                    }}
                    placeholder="PC'ye link veya metin gönder..."
                  />
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Send size={13} />}
                  disabled={!mobileTextDraft.trim()}
                  onClick={() => void handleMobileSendText()}
                >
                  Gönder
                </Button>
              </div>

              {mobileItems.length > 0 && (
                <div className="drop-feed">
                  <div className="drop-feed-head">
                    <span>AKTARIM AKIŞI ({mobileItems.length})</span>
                  </div>
                  <div className="drop-feed-list">
                    {mobileItems.map((item) => (
                      <div key={item.id} className="drop-item">
                        <div className="drop-item-left">
                          <div className="drop-item-ico">
                            {item.kind === "text" ? (
                              <FileText size={14} />
                            ) : (
                              <Paperclip size={14} />
                            )}
                          </div>
                          <div className="drop-item-copy">
                            <span className="drop-item-name">
                              {item.kind === "text" ? item.text : item.name}
                            </span>
                            <span className="drop-item-meta">
                              {item.direction === "pc_to_device" ? "PC'den" : "Telefondan"}
                              {item.sizeBytes ? ` · ${formatSize(item.sizeBytes)}` : ""}
                            </span>
                          </div>
                        </div>
                        <div className="drop-item-actions">
                          {item.kind === "text" && item.text ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              leftIcon={<Copy size={12} />}
                              onClick={() => {
                                void dropActions.copyText(item.text!);
                                toast({ variant: "success", title: "Panoya kopyalandı" });
                              }}
                            >
                              Kopyala
                            </Button>
                          ) : (
                            <a
                              href={`${activeBaseUrl}/api/file/${encodeURIComponent(item.id)}?pin=${encodeURIComponent(activePin)}`}
                              download={item.name}
                              className="ui-btn ui-btn-primary ui-btn-sm"
                              style={{ textDecoration: "none" }}
                            >
                              <Download size={12} /> İndir
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="drop-mob-wait">
              <p className="drop-mob-wait-txt">
                {mobileError ??
                  "PC'de Yerel Aktarım'ı başlattığında aynı Wi-Fi üzerinden otomatik bağlanır."}
              </p>
              <div className="drop-mob-wait-actions">
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<RefreshCw size={13} />}
                  onClick={() => void refreshMobileLan()}
                >
                  Tekrar Dene
                </Button>
                {activeBaseUrl && activePin && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      window.open(
                        `${activeBaseUrl}/?pin=${encodeURIComponent(activePin)}`,
                        "_blank",
                        "noopener,noreferrer"
                      )
                    }
                  >
                    Tarayıcıda Aç
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
