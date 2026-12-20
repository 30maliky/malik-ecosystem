import { useEffect, useMemo, useState } from "react";
import {
  Copy,
  ExternalLink,
  FileText,
  FolderOpen,
  Paperclip,
  Power,
  Send,
  Trash2,
  Upload,
  Wifi
} from "lucide-react";
import { Badge, Button, Input, Modal, useToast } from "@malik/ui";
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

  const [textDraft, setTextDraft] = useState("");
  const [manualOpen, setManualOpen] = useState(false);
  const [manualIp, setManualIp] = useState("");
  const [manualPin, setManualPin] = useState("");

  useEffect(() => {
    if (savedEndpoint) {
      setManualIp(savedEndpoint.ip);
      setManualPin(savedEndpoint.pin);
    }
  }, [savedEndpoint?.ip, savedEndpoint?.pin]);

  // Auto-start LAN server when Desktop user opens MalikDrop for instant zero-click readiness
  useEffect(() => {
    if (open && isDesktop && status && !status.running && !loading) {
      void dropActions.start();
    }
  }, [open, isDesktop, status?.running, loading]);

  async function handleCopyUrl() {
    if (!status?.url) return;
    await dropActions.copyText(status.url);
    toast({ variant: "success", title: "Bağlantı kopyalandı" });
  }

  async function handleSendText() {
    const t = textDraft.trim();
    if (!t) return;
    await dropActions.sendText(t);
    setTextDraft("");
    toast({ variant: "success", title: "Metin paylaşıldı" });
  }

  async function handleOpenMobileLan() {
    let targetUrl = savedEndpoint?.url ?? "";
    if (manualOpen && manualIp.trim() && manualPin.trim()) {
      const saved = await dropActions.saveManualEndpoint(manualIp, 47831, manualPin);
      targetUrl = saved.url;
    }
    if (!targetUrl) {
      toast({
        variant: "warning",
        title: "Önce PC'de Yerel Aktarım'ı aç",
        description: "Veya aşağıdan PC'nin IP ve PIN bilgisini manuel gir."
      });
      return;
    }
    window.open(targetUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Yerel Aktarım (MalikDrop)"
      icon={<Wifi size={16} />}
      maxWidth={560}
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
              onClick={() => void (status?.running ? dropActions.stop() : dropActions.start())}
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
                <span className="drop-connect-lbl">TELEFON KAMERASIYLA OKUT (İNTERNETSİZ)</span>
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
                      if (e.key === "Enter") void handleSendText();
                    }}
                    placeholder="Telefona link veya metin gönder..."
                  />
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<Send size={13} />}
                  disabled={!textDraft.trim()}
                  onClick={() => void handleSendText()}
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
                      QR kodu telefonunla okut veya yukarıdan dosya/metin ekle.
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
                              {item.direction === "device_to_pc" ? "Telefondan geldi" : "PC'den paylaşıldı"}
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
        /* Mobile / Web Client View */
        <div className="drop-stack">
          <div className="drop-mobile-hero">
            <div className="drop-status-left">
              <span className={`drop-dot ${savedEndpoint ? "is-on" : ""}`} />
              <div>
                <div className="drop-status-title">
                  {savedEndpoint
                    ? `PC Hazır · ${savedEndpoint.ip}`
                    : "PC Bağlantısı Bekleniyor"}
                </div>
                <div className="drop-status-sub">
                  Aynı Wi-Fi'da internetsiz, sınırsız boyut ve tam hız (50–100 MB/s) dosya/video aktarımı.
                </div>
              </div>
            </div>

            <Button
              variant="primary"
              size="md"
              leftIcon={<ExternalLink size={14} />}
              onClick={() => void handleOpenMobileLan()}
            >
              PC'ye Bağlan (Tam Hız Wi-Fi)
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setManualOpen((v) => !v)}
            >
              {manualOpen ? "Manuel Girişi Gizle" : "IP veya PIN Değiştiyse Manuel Gir"}
            </Button>

            {manualOpen && (
              <div className="drop-manual-grid">
                <Input
                  value={manualIp}
                  onChange={(e) => setManualIp(e.target.value)}
                  placeholder="PC IP (örn. 192.168.1.42)"
                />
                <Input
                  value={manualPin}
                  onChange={(e) => setManualPin(e.target.value)}
                  placeholder="6 hane PIN"
                  maxLength={6}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
