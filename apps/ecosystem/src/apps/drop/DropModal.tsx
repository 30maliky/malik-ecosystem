import { useEffect, useMemo, useState } from "react";
import {
  Copy,
  Download,
  FileText,
  FolderOpen,
  Paperclip,
  Power,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Square,
  Trash2,
  Wifi,
  Zap
} from "lucide-react";
import type { LocalDropItem } from "@malik/shared";
import {
  Badge,
  Button,
  FileDropzone,
  Input,
  Modal,
  Progress,
  Scroll,
  Tooltip,
  useToast
} from "@malik/ui";
import type { ToolModalProps } from "../../core/types";
import { buildLanBaseUrl } from "./lanGuard";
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

function formatPinDisplay(pin: string): string {
  const clean = pin.trim();
  if (clean.length === 6) return `${clean.slice(0, 3)} ${clean.slice(3)}`;
  return clean;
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
  const desktopRunning = Boolean(isDesktop && status?.running);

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
    return buildLanBaseUrl(ip, port);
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
      setMobileError(
        "PC'ye aynı Wi-Fi üzerinden ulaşılamadı. PC'de Yerel Aktarım'ın açık olduğundan emin ol."
      );
    }
  }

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
    toast({ variant: "success", title: "Bağlantı kopyalandı", durationMs: 1800 });
  }

  async function handleCopyPin() {
    if (!status?.pin) return;
    await dropActions.copyText(status.pin);
    toast({ variant: "success", title: "PIN kopyalandı", durationMs: 1800 });
  }

  async function handleSendTextDesktop() {
    const t = textDraft.trim();
    if (!t) return;
    await dropActions.sendText(t);
    setTextDraft("");
    toast({ variant: "success", title: "Metin paylaşıldı", durationMs: 1800 });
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

  async function handleDesktopDropFiles(droppedFiles: File[]) {
    if (!droppedFiles.length) return;
    const paths = droppedFiles
      .map((f) => {
        const viaBridge = window.malikDesktop?.drop?.getPathForFile?.(f);
        if (viaBridge) return viaBridge;
        const legacy = (f as File & { path?: string }).path;
        return typeof legacy === "string" ? legacy : "";
      })
      .filter(Boolean);

    if (paths.length > 0) {
      await dropActions.addFiles(paths);
      toast({ variant: "success", title: `${paths.length} dosya paylaşıldı`, durationMs: 1800 });
    } else {
      await dropActions.addFiles();
    }
  }

  async function handleMobileUploadFiles(files: File[]) {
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
    if (!buildLanBaseUrl(manualIp, savedEndpoint?.port || 47831)) {
      toast({
        variant: "danger",
        title: "Geçersiz adres",
        description:
          "Yalnızca yerel ağ IP'leri kabul edilir (192.168.x.x, 10.x.x.x, 172.16-31.x.x)."
      });
      return;
    }
    await dropActions.saveManualEndpoint(manualIp, savedEndpoint?.port || 47831, manualPin);
    setManualOpen(false);
    void refreshMobileLan();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Yerel Aktarım"
      icon={<Wifi size={16} strokeWidth={1.8} />}
      maxWidth={desktopRunning ? 780 : 500}
    >
      {isDesktop ? (
        desktopRunning && status ? (
          /* ACTIVE DESKTOP COMMAND CENTER (2-Column) */
          <div className="drop-stack">
            <div className="drop-active-bar">
              <div className="drop-active-meta">
                <Badge variant="success" dot>
                  Sunucu Aktif
                </Badge>
                <span className="drop-active-clients">
                  {status.connectedClients === 0
                    ? "Cihaz bekleniyor"
                    : `${status.connectedClients} bağlı cihaz`}
                </span>
              </div>
              <div className="drop-active-actions">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<FolderOpen size={13} strokeWidth={1.8} />}
                  onClick={() => void dropActions.openReceiveDir()}
                >
                  Gelen Klasörü
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={<Square size={12} strokeWidth={2.2} />}
                  disabled={loading}
                  onClick={() => void handleToggleDesktopServer()}
                >
                  Durdur
                </Button>
              </div>
            </div>

            <div className="drop-two-col">
              {/* Left: QR + Click-to-Copy LAN & PIN */}
              <div className="drop-qr-panel">
                {status.url && (
                  <div className="drop-qr-box">
                    <QrSvg value={status.url} />
                  </div>
                )}

                <div className="drop-cred-stack">
                  <Tooltip content="Bağlantıyı kopyala" placement="top">
                    <button
                      type="button"
                      className="drop-copy-pill"
                      onClick={() => void handleCopyUrl()}
                    >
                      <span className="drop-copy-pill-val">
                        {status.ip}:{status.port}
                      </span>
                      <Copy size={12} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  </Tooltip>

                  <Tooltip content="6 haneli PIN kodunu kopyala" placement="top">
                    <button
                      type="button"
                      className="drop-pin-pill"
                      onClick={() => void handleCopyPin()}
                    >
                      <span className="drop-pin-pill-k">PIN</span>
                      <strong className="drop-pin-pill-v">{formatPinDisplay(status.pin)}</strong>
                      <Copy size={12} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  </Tooltip>
                </div>
              </div>

              {/* Right: Share Actions + Live Feed */}
              <div className="drop-workspace-col">
                <FileDropzone
                  files={[]}
                  unlimited
                  title="Dosyaları buraya sürükleyin veya seçin"
                  subtitle="Sınırsız boyut · İnternetsiz tam Wi-Fi hızı"
                  onClickSelect={() => void dropActions.addFiles()}
                  onChange={(dropped) => void handleDesktopDropFiles(dropped)}
                />

                <Input
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleSendTextDesktop();
                  }}
                  placeholder="Telefona link veya metin gönder..."
                  aria-label="Telefona gönderilecek metin"
                  rightAction={
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<Send size={12} strokeWidth={1.9} />}
                      disabled={!textDraft.trim()}
                      onClick={() => void handleSendTextDesktop()}
                    >
                      Gönder
                    </Button>
                  }
                />

                <div className="drop-feed">
                  <div className="drop-feed-head">
                    <span>Aktarım Akışı · {status.items.length}</span>
                    {status.items.length > 0 && (
                      <Button variant="secondary" size="sm" onClick={() => void dropActions.clearItems()}>
                        Temizle
                      </Button>
                    )}
                  </div>
                  <Scroll fadeEdges className="drop-feed-scroll">
                    <div className="drop-feed-list">
                      {status.items.length === 0 ? (
                        <div className="drop-empty">
                          QR kodu telefonla tara veya yukarıdan dosya/metin ekle.
                        </div>
                      ) : (
                        status.items.map((item) => (
                          <div key={item.id} className="drop-item">
                            <div className="drop-item-left">
                              <div className="drop-item-ico">
                                {item.kind === "text" ? (
                                  <FileText size={14} strokeWidth={1.75} />
                                ) : (
                                  <Paperclip size={14} strokeWidth={1.75} />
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
                                <Tooltip content="Kopyala" placement="top">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    iconOnly
                                    onClick={() => {
                                      void dropActions.copyText(item.text!);
                                      toast({ variant: "success", title: "Panoya kopyalandı" });
                                    }}
                                    aria-label="Kopyala"
                                  >
                                    <Copy size={13} />
                                  </Button>
                                </Tooltip>
                              ) : item.filePath ? (
                                <Tooltip content="Klasörde göster" placement="top">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    iconOnly
                                    onClick={() => void dropActions.showInFolder(item.filePath!)}
                                    aria-label="Klasörde göster"
                                  >
                                    <FolderOpen size={13} />
                                  </Button>
                                </Tooltip>
                              ) : null}
                              <Tooltip content="Kaldır" placement="top">
                                <Button
                                  variant="danger"
                                  size="sm"
                                  iconOnly
                                  onClick={() => void dropActions.removeItem(item.id)}
                                  aria-label="Kaldır"
                                >
                                  <Trash2 size={13} />
                                </Button>
                              </Tooltip>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </Scroll>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* REFINED IDLE HERO (Desktop) */
          <div className="drop-idle-hero">
            <span className="drop-idle-icon" aria-hidden="true">
              <Wifi size={20} strokeWidth={1.8} />
            </span>

            <div className="drop-idle-copy">
              <h3>Aynı Wi-Fi&apos;da Anında Aktarım</h3>
              <p>
                İnternet kullanmadan telefon, tablet ve bilgisayar arasında tam hızda dosya, fotoğraf
                ve metin paylaş.
              </p>
            </div>

            <div className="drop-idle-specs">
              <span className="drop-spec-chip">
                <Zap size={12} strokeWidth={1.9} aria-hidden="true" />
                Tam Wi-Fi Hızı
              </span>
              <span className="drop-spec-chip">
                <ShieldCheck size={12} strokeWidth={1.9} aria-hidden="true" />
                6 Haneli PIN
              </span>
              <span className="drop-spec-chip">
                <Smartphone size={12} strokeWidth={1.9} aria-hidden="true" />
                QR ile Bağlan
              </span>
            </div>

            <Button
              variant="primary"
              size="md"
              leftIcon={<Power size={14} strokeWidth={2} />}
              loading={loading}
              onClick={() => void handleToggleDesktopServer()}
            >
              Sunucuyu Başlat
            </Button>
          </div>
        )
      ) : (
        /* Ultra-Clean Mobile / Web LAN Transfer UI */
        <div className="drop-stack">
          <div className="drop-mob-top">
            <div className="drop-active-meta">
              <Badge variant={mobileConnected ? "success" : "neutral"} dot>
                {mobileConnected ? "Bağlı" : "Bağlı Değil"}
              </Badge>
              <span className="drop-active-clients">
                {manualIp || savedEndpoint?.ip || "Aynı Wi-Fi"}
              </span>
            </div>
            <div className="drop-item-actions">
              <Button
                variant="secondary"
                size="sm"
                iconOnly
                onClick={() => void refreshMobileLan()}
                aria-label="Yeniden bağlan"
              >
                <RefreshCw size={13} />
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setManualOpen((v) => !v)}>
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
              <FileDropzone
                files={[]}
                unlimited
                title="Dosya, fotoğraf veya video seçin"
                subtitle="Sınırsız boyut · İnternetsiz tam Wi-Fi hızı"
                onChange={(picked) => void handleMobileUploadFiles(picked)}
              />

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

              <Input
                value={mobileTextDraft}
                onChange={(e) => setMobileTextDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleMobileSendText();
                }}
                placeholder="PC'ye link veya metin gönder..."
                aria-label="PC'ye gönderilecek metin"
                rightAction={
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<Send size={12} strokeWidth={1.9} />}
                    disabled={!mobileTextDraft.trim()}
                    onClick={() => void handleMobileSendText()}
                  >
                    Gönder
                  </Button>
                }
              />

              {mobileItems.length > 0 && (
                <div className="drop-feed">
                  <div className="drop-feed-head">
                    <span>Aktarım Akışı · {mobileItems.length}</span>
                  </div>
                  <Scroll fadeEdges className="drop-feed-scroll">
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
                  </Scroll>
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
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
