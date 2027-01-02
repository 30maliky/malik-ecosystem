import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  Sparkles,
  Square,
  Trash2,
  Wifi,
  Zap
} from "lucide-react";
import type { LocalDropItem } from "@malik/shared";
import { Badge, Button, FileDropzone, Input, Modal, Progress, Scroll, Tooltip, useToast } from "@malik/ui";
import type { ToolModalProps } from "../../core/types";
import { getClientRuntime } from "../../lib/runtime";
import { buildLanBaseUrl } from "./lanGuard";
import { dropActions, useDropStore } from "./store";
import "./drop.css";

function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${(bytes / 1073741824).toFixed(2)} GB`;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

export function DropModal({ open, onClose }: ToolModalProps) {
  const { status, savedEndpoint, loading } = useDropStore();
  const { toast } = useToast();
  const runtime = useMemo(() => getClientRuntime(), []);
  const isDesktop = Boolean(typeof window !== "undefined" && window.malikDesktop?.drop);
  const desktopRunning = Boolean(isDesktop && status?.running);

  // Desktop state
  const [textDraft, setTextDraft] = useState("");

  // Mobile / Web zero-IP zero-PIN auto-paired client state
  const [mobileConnected, setMobileConnected] = useState(false);
  const [mobileConnecting, setMobileConnecting] = useState(false);
  const [mobileError, setMobileError] = useState<string | null>(null);
  const [mobileItems, setMobileItems] = useState<LocalDropItem[]>([]);
  const [mobileTextDraft, setMobileTextDraft] = useState("");
  const [uploadProgress, setUploadProgress] = useState<{
    name: string;
    percent: number;
    speed: string;
  } | null>(null);
  const activeUploadXhrRef = useRef<XMLHttpRequest | null>(null);
  const uploadAbortedRef = useRef(false);
  const connectTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open && activeUploadXhrRef.current) {
      uploadAbortedRef.current = true;
      activeUploadXhrRef.current.abort();
      activeUploadXhrRef.current = null;
      setUploadProgress(null);
    }
    return () => {
      if (activeUploadXhrRef.current) {
        uploadAbortedRef.current = true;
        activeUploadXhrRef.current.abort();
        activeUploadXhrRef.current = null;
      }
      if (connectTimeoutRef.current !== null) {
        window.clearTimeout(connectTimeoutRef.current);
        connectTimeoutRef.current = null;
      }
    };
  }, [open]);

  const activeBaseUrl = useMemo(() => {
    if (!savedEndpoint?.ip || !savedEndpoint.active) return null;
    return buildLanBaseUrl(savedEndpoint.ip, savedEndpoint.port || 47831);
  }, [savedEndpoint?.ip, savedEndpoint?.port, savedEndpoint?.active]);

  const activePin = (savedEndpoint?.pin || "").trim();

  const probeDesktopLan = useCallback(
    async (silent = true): Promise<boolean> => {
      if (!activeBaseUrl || !activePin) {
        setMobileConnected(false);
        return false;
      }
      try {
        const res = await fetch(`${activeBaseUrl}/api/items?pin=${encodeURIComponent(activePin)}`, {
          cache: "no-store"
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { items?: LocalDropItem[] };
        setMobileConnected(true);
        setMobileConnecting(false);
        setMobileError(null);
        setMobileItems(Array.isArray(data.items) ? data.items : []);
        if (connectTimeoutRef.current !== null) {
          window.clearTimeout(connectTimeoutRef.current);
          connectTimeoutRef.current = null;
        }
        return true;
      } catch {
        setMobileConnected(false);
        if (!silent) {
          setMobileError("PC'ye ulaşılamadı. Bilgisayarının açık ve aynı Wi-Fi'da olduğundan emin ol.");
        }
        return false;
      }
    },
    [activeBaseUrl, activePin]
  );

  // Auto-connect whenever PC publishes an active endpoint via cloudSync
  useEffect(() => {
    if (!open || isDesktop) return;
    if (!activeBaseUrl || !activePin) {
      setMobileConnected(false);
      return;
    }

    let alive = true;
    let sseConnected = false;
    void probeDesktopLan(true);

    const pollId = window.setInterval(() => {
      if (alive && !sseConnected) void probeDesktopLan(true);
    }, 2500);

    let es: EventSource | null = null;
    try {
      es = new EventSource(`${activeBaseUrl}/api/events?pin=${encodeURIComponent(activePin)}`);
      es.onopen = () => {
        sseConnected = true;
      };
      es.onerror = () => {
        sseConnected = false;
      };
      es.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as { type?: string; items?: LocalDropItem[] };
          if (msg.type === "items" && Array.isArray(msg.items) && alive) {
            sseConnected = true;
            setMobileConnected(true);
            setMobileConnecting(false);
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
  }, [open, isDesktop, activeBaseUrl, activePin, probeDesktopLan]);

  async function handleToggleDesktopServer() {
    if (desktopRunning) {
      await dropActions.stop();
      toast({ variant: "info", title: "Yerel Aktarım durduruldu", durationMs: 1800 });
    } else {
      const st = await dropActions.start();
      if (st?.running) {
        toast({
          variant: "success",
          title: "Yerel Aktarım başlatıldı",
          description: "Aynı Wi-Fi'daki cihazların otomatik bağlanacak.",
          durationMs: 2400
        });
      }
    }
  }

  async function handleMobileStartTransfer() {
    setMobileError(null);
    setMobileConnecting(true);

    // 1. If PC is already running, connect immediately
    const immediate = await probeDesktopLan(true);
    if (immediate) return;

    // 2. Otherwise wake PC's LAN server silently via cloudSync signal
    await dropActions.requestDesktopStart(runtime.kind === "mobile" ? "mobile" : "web");

    if (connectTimeoutRef.current !== null) {
      window.clearTimeout(connectTimeoutRef.current);
    }
    connectTimeoutRef.current = window.setTimeout(() => {
      connectTimeoutRef.current = null;
      setMobileConnecting(false);
      setMobileError("PC'ye ulaşılamadı. Bilgisayarının açık ve aynı Wi-Fi'da olduğundan emin ol.");
    }, 10_000);
  }

  async function handleMobileStopTransfer() {
    if (activeUploadXhrRef.current) {
      uploadAbortedRef.current = true;
      activeUploadXhrRef.current.abort();
      activeUploadXhrRef.current = null;
    }
    setUploadProgress(null);
    setMobileConnected(false);
    setMobileConnecting(false);
    setMobileItems([]);
    await dropActions.requestDesktopStop(runtime.kind === "mobile" ? "mobile" : "web");
    toast({ variant: "info", title: "Yerel Aktarım durduruldu", durationMs: 1800 });
  }

  async function handleSendDesktopText() {
    const t = textDraft.trim();
    if (!t) return;
    await dropActions.sendText(t);
    setTextDraft("");
    toast({ variant: "success", title: "Cihazlara gönderildi", durationMs: 1600 });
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
      if (!res.ok) throw new Error("fail");
      setMobileTextDraft("");
      toast({ variant: "success", title: "PC'ye gönderildi", durationMs: 1600 });
      void probeDesktopLan(true);
    } catch {
      toast({ variant: "danger", title: "Metin gönderilemedi" });
    }
  }

  async function handleDesktopDropFiles(files: File[]) {
    if (!files.length) return;
    const paths = files
      .map((f) => {
        const bridge = window.malikDesktop as { getPathForFile?: (file: File) => string } | undefined;
        const resolved = bridge?.getPathForFile?.(f);
        if (resolved) return resolved;
        const legacy = (f as unknown as { path?: string }).path;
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
    uploadAbortedRef.current = false;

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
        activeUploadXhrRef.current = xhr;
        const started = performance.now();
        xhr.open(
          "POST",
          `${activeBaseUrl}/api/upload?pin=${encodeURIComponent(activePin)}&name=${encodeURIComponent(f.name)}`
        );
        xhr.setRequestHeader("Content-Type", f.type || "application/octet-stream");
        xhr.upload.onprogress = (ev) => {
          if (!ev.lengthComputable || uploadAbortedRef.current) return;
          const pct = Math.round((ev.loaded / ev.total) * 100);
          const sec = Math.max(0.05, (performance.now() - started) / 1000);
          const mbps = (ev.loaded / 1048576 / sec).toFixed(1);
          setUploadProgress({
            name: files.length > 1 ? `(${i + 1}/${files.length}) ${f.name}` : f.name,
            percent: pct,
            speed: `${mbps} MB/s`
          });
        };
        xhr.onload = () => {
          if (activeUploadXhrRef.current === xhr) activeUploadXhrRef.current = null;
          resolve(xhr.status >= 200 && xhr.status < 300);
        };
        xhr.onerror = () => {
          if (activeUploadXhrRef.current === xhr) activeUploadXhrRef.current = null;
          resolve(false);
        };
        xhr.onabort = () => {
          if (activeUploadXhrRef.current === xhr) activeUploadXhrRef.current = null;
          resolve(false);
        };
        xhr.send(f);
      });

      if (uploadAbortedRef.current) break;
      if (ok) okCount += 1;
    }

    setUploadProgress(null);
    if (okCount > 0) {
      toast({ variant: "success", title: `${okCount} dosya PC'ye aktarıldı` });
      void probeDesktopLan(true);
    } else if (!uploadAbortedRef.current) {
      toast({ variant: "danger", title: "Dosya gönderilemedi" });
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Yerel Aktarım"
      icon={<Wifi size={16} strokeWidth={1.8} />}
      maxWidth={desktopRunning || mobileConnected ? 580 : 480}
    >
      {isDesktop ? (
        desktopRunning && status ? (
          /* ACTIVE DESKTOP — Zero IP / Zero PIN / Zero QR clutter */
          <div className="drop-stack">
            <div className="drop-active-bar">
              <div className="drop-active-meta">
                <Badge variant="success" dot>
                  Aktarım Aktif
                </Badge>
                <span className="drop-active-clients">
                  {status.connectedClients === 0
                    ? "Cihaz bekleniyor"
                    : `${status.connectedClients} bağlı cihaz`}
                </span>
              </div>
              <div className="drop-active-actions">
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

            <FileDropzone
              files={[]}
              unlimited
              title="Dosya bırakın veya seçin"
              subtitle="Bağlı cihazlara tam Wi-Fi hızında anında gönderilir"
              onChange={(picked) => void handleDesktopDropFiles(picked)}
            />

            <Input
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleSendDesktopText();
              }}
              placeholder="Cihazlara link veya metin gönder..."
              aria-label="Cihazlara gönderilecek metin"
              rightAction={
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Send size={12} strokeWidth={1.9} />}
                  disabled={!textDraft.trim()}
                  onClick={() => void handleSendDesktopText()}
                >
                  Gönder
                </Button>
              }
            />

            <div className="drop-feed">
              <div className="drop-feed-head">
                <span>Aktarım Akışı · {status.items.length}</span>
                {status.items.length > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void dropActions.clearItems()}
                  >
                    Temizle
                  </Button>
                )}
              </div>

              <Scroll fadeEdges className="drop-feed-scroll">
                <div className="drop-feed-list">
                  {status.items.length === 0 ? (
                    <div className="drop-empty">
                      Henüz aktarım yok. Telefondan Yerel Aktarım&apos;ı açtığında otomatik bağlanır.
                    </div>
                  ) : (
                    status.items.map((item) => (
                      <div key={item.id} className="drop-item">
                        <div className="drop-item-left">
                          <div className="drop-item-ico">
                            {item.kind === "text" ? (
                              <FileText size={14} strokeWidth={1.8} />
                            ) : (
                              <Paperclip size={14} strokeWidth={1.8} />
                            )}
                          </div>
                          <div className="drop-item-copy">
                            <span className="drop-item-name">
                              {item.kind === "text" ? item.text : item.name}
                            </span>
                            <span className="drop-item-meta">
                              {item.direction === "pc_to_device" ? "PC → Cihaz" : "Cihaz → PC"}
                              {item.sizeBytes ? ` · ${formatSize(item.sizeBytes)}` : ""}
                              {` · ${formatTime(item.createdAt)}`}
                            </span>
                          </div>
                        </div>

                        <div className="drop-item-actions">
                          {item.kind === "text" && item.text && (
                            <Tooltip content="Panoya kopyala" placement="top">
                              <Button
                                variant="secondary"
                                size="sm"
                                iconOnly
                                onClick={() => {
                                  void dropActions.copyText(item.text!);
                                  toast({ variant: "success", title: "Panoya kopyalandı", durationMs: 1400 });
                                }}
                                aria-label="Metni kopyala"
                              >
                                <Copy size={13} />
                              </Button>
                            </Tooltip>
                          )}
                          {item.kind === "file" && item.filePath && (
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
                          )}
                          <Tooltip content="Listeden kaldır" placement="top">
                            <Button
                              variant="secondary"
                              size="sm"
                              iconOnly
                              onClick={() => void dropActions.removeItem(item.id)}
                              aria-label="Öğeyi kaldır"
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
        ) : (
          /* UNIFIED IDLE HERO (Desktop) */
          <div className="drop-idle-hero">
            <span className="drop-idle-icon" aria-hidden="true">
              <Wifi size={20} strokeWidth={1.8} />
            </span>

            <div className="drop-idle-copy">
              <h3>Aynı Wi-Fi&apos;da Anında Aktarım</h3>
              <p>
                İnternet kullanmadan bilgisayarın ve telefonun arasında tam Wi-Fi hızında dosya,
                fotoğraf ve metin paylaş.
              </p>
            </div>

            <div className="drop-idle-specs">
              <span className="drop-spec-chip">
                <Zap size={12} strokeWidth={1.9} aria-hidden="true" />
                Tam Wi-Fi Hızı
              </span>
              <span className="drop-spec-chip">
                <Sparkles size={12} strokeWidth={1.9} aria-hidden="true" />
                Otomatik Eşleşme
              </span>
              <span className="drop-spec-chip">
                <ShieldCheck size={12} strokeWidth={1.9} aria-hidden="true" />
                Şifreli Oturum
              </span>
            </div>

            <Button
              variant="primary"
              size="md"
              leftIcon={<Power size={14} strokeWidth={2} />}
              loading={loading}
              onClick={() => void handleToggleDesktopServer()}
            >
              Aktarımı Başlat
            </Button>
          </div>
        )
      ) : mobileConnected ? (
        /* ACTIVE MOBILE / WEB — Identical clean layout to Desktop */
        <div className="drop-stack">
          <div className="drop-active-bar">
            <div className="drop-active-meta">
              <Badge variant="success" dot>
                PC Bağlı
              </Badge>
              <span className="drop-active-clients">Aynı Wi-Fi · Tam Hız</span>
            </div>
            <div className="drop-active-actions">
              <Button
                variant="danger"
                size="sm"
                leftIcon={<Square size={12} strokeWidth={2.2} />}
                onClick={() => void handleMobileStopTransfer()}
              >
                Durdur
              </Button>
            </div>
          </div>

          <FileDropzone
            files={[]}
            unlimited
            title="Dosya, fotoğraf veya video seçin"
            subtitle="PC'ye tam Wi-Fi hızında anında gönderilir"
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
                            className="ui-btn ui-btn-accent ui-btn-sm"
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
        </div>
      ) : (
        /* UNIFIED IDLE HERO (Mobile / Web — 100% identical to Desktop!) */
        <div className="drop-idle-hero">
          <span className="drop-idle-icon" aria-hidden="true">
            <Wifi size={20} strokeWidth={1.8} />
          </span>

          <div className="drop-idle-copy">
            <h3>Aynı Wi-Fi&apos;da Anında Aktarım</h3>
            <p>
              {mobileError ??
                "İnternet kullanmadan bilgisayarın ve telefonun arasında tam Wi-Fi hızında dosya, fotoğraf ve metin paylaş."}
            </p>
          </div>

          <div className="drop-idle-specs">
            <span className="drop-spec-chip">
              <Zap size={12} strokeWidth={1.9} aria-hidden="true" />
              Tam Wi-Fi Hızı
            </span>
            <span className="drop-spec-chip">
              <Sparkles size={12} strokeWidth={1.9} aria-hidden="true" />
              Otomatik Eşleşme
            </span>
            <span className="drop-spec-chip">
              <ShieldCheck size={12} strokeWidth={1.9} aria-hidden="true" />
              Şifreli Oturum
            </span>
          </div>

          <Button
            variant="primary"
            size="md"
            leftIcon={<Power size={14} strokeWidth={2} />}
            loading={mobileConnecting}
            onClick={() => void handleMobileStartTransfer()}
          >
            {mobileConnecting ? "PC'ye Bağlanılıyor..." : "Aktarımı Başlat"}
          </Button>
        </div>
      )}
    </Modal>
  );
}
