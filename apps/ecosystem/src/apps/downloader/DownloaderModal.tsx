import { useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Button,
  Input,
  Modal,
  Progress,
  Scroll,
  useToast
} from "@malik/ui";
import {
  ClipboardPaste,
  CloudDownload,
  Download,
  Film,
  Image as ImageIcon,
  Link2,
  Music,
  RotateCcw,
  Search,
  Trash2,
  Wrench,
  X
} from "lucide-react";
import type { DownloadFormat } from "@malik/shared";
import { ecosystemServices } from "../../core/services";
import type { ToolModalProps } from "../../core/types";
import { getClientRuntime } from "../../lib/runtime";
import { detectMediaFromUrl, type DetectedMediaKind } from "./detectMedia";
import { inspectMobileMedia } from "./inspectMobile";
import { readNativeMobileClipboard, triggerNativeHaptic } from "./nativeBridge";
import { downloaderActions, formatBytes, useDownloaderStore } from "./store";
import "./downloader.css";

interface InspectedMedia {
  url: string;
  directUrl?: string;
  photos?: string[];
  title: string;
  uploader?: string;
  platform: string;
  thumbnail?: string;
  durationSec?: number;
  fileSizeBytes?: number;
  format: DownloadFormat;
  kind: "video" | "audio" | "image";
  isDirectFile: boolean;
}

function formatDuration(sec?: number): string | null {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return null;
  const total = Math.round(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function kindLabel(kind: "video" | "audio" | "image"): string {
  if (kind === "image") return "Resim";
  if (kind === "audio") return "Ses";
  return "Video";
}

function kindIcon(kind: DetectedMediaKind, size = 16) {
  switch (kind) {
    case "video":
      return <Film size={size} strokeWidth={1.75} />;
    case "audio":
      return <Music size={size} strokeWidth={1.75} />;
    default:
      return <ImageIcon size={size} strokeWidth={1.75} />;
  }
}

export function DownloaderModal({ open, onClose }: ToolModalProps) {
  const { ready, incomingSharedUrl, tools, jobs } = useDownloaderStore();
  const { toast } = useToast();

  const [url, setUrl] = useState("");
  const [inspecting, setInspecting] = useState(false);
  const [inspected, setInspected] = useState<InspectedMedia | null>(null);
  const [thumbFailed, setThumbFailed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open && incomingSharedUrl) {
      setUrl(incomingSharedUrl);
      setInspected(null);
      setThumbFailed(false);
      downloaderActions.setIncomingSharedUrl(null);
      triggerNativeHaptic();
    }
  }, [open, incomingSharedUrl]);

  const runtime = getClientRuntime();
  const isDesktop = runtime.kind === "desktop";
  const isMobile = runtime.kind === "mobile";
  const needsTools = isDesktop && ready && (!tools.ytDlpAvailable || !tools.ffmpegAvailable);

  const trimmedUrl = url.trim();
  const hasUrlText = trimmedUrl.length > 0;
  const isInspectedCurrent = Boolean(inspected && inspected.url === trimmedUrl);

  const detected = useMemo(() => {
    return detectMediaFromUrl(trimmedUrl, "best", "320");
  }, [trimmedUrl]);

  const handleUrlChange = (next: string) => {
    setUrl(next);
    if (inspected && inspected.url !== next.trim()) {
      setInspected(null);
      setThumbFailed(false);
    }
  };

  const handleClear = () => {
    setUrl("");
    setInspected(null);
    setThumbFailed(false);
    inputRef.current?.focus();
  };

  const handlePaste = async () => {
    try {
      if (!isDesktop) {
        const nativeText = await readNativeMobileClipboard();
        if (nativeText !== null) {
          const clip = nativeText.trim();
          if (!clip) {
            toast({ variant: "info", title: "Pano boş" });
            return;
          }
          handleUrlChange(clip);
          triggerNativeHaptic();
          return;
        }
      }

      const clip = (await navigator.clipboard.readText()).trim();
      if (!clip) {
        toast({ variant: "info", title: "Pano boş" });
        return;
      }
      handleUrlChange(clip);
      triggerNativeHaptic();
    } catch {
      inputRef.current?.focus();
      toast({
        variant: "info",
        title: "Klavyeden yapıştır",
        description: "Alana dokunup klavye önerisinden yapıştırabilirsin."
      });
    }
  };

  const handleInspect = async () => {
    if (!/^https?:\/\//i.test(trimmedUrl)) {
      toast({ variant: "warning", title: "Geçerli bir bağlantı gir (https://...)" });
      return;
    }

    const baseDetect = detectMediaFromUrl(trimmedUrl, "best", "320");
    const fallbackTitle =
      baseDetect?.suggestedFileName ||
      trimmedUrl.replace(/^https?:\/\//i, "").replace(/\/+$/, "").slice(0, 64);

    setInspecting(true);
    setThumbFailed(false);

    try {
      if (isDesktop) {
        const info = await ecosystemServices.downloader.inspect(trimmedUrl).catch(() => null);
        if (info?.ok) {
          const rawKind: DetectedMediaKind =
            info.mediaKind ??
            (info.isDirectFile
              ? baseDetect?.kind ?? "file"
              : baseDetect?.format === "mp3" || baseDetect?.format === "m4a"
                ? "audio"
                : "video");

          if (rawKind === "file") {
            toast({
              variant: "warning",
              title: "Sadece video, ses veya resim desteklenir"
            });
            return;
          }

          const fmt: DownloadFormat = info.isDirectFile
            ? "direct"
            : rawKind === "audio"
              ? "mp3"
              : "mp4";

          setInspected({
            url: trimmedUrl,
            directUrl: info.directUrl,
            photos: info.photos,
            title: info.title || fallbackTitle,
            uploader: info.uploader,
            platform: info.platform || baseDetect?.platform || "Web",
            thumbnail: info.thumbnail,
            durationSec: info.durationSec,
            fileSizeBytes: info.fileSizeBytes,
            format: fmt,
            kind: rawKind,
            isDirectFile: Boolean(info.isDirectFile)
          });
          triggerNativeHaptic();
          return;
        }
        toast({
          variant: "warning",
          title: "Medya bulunamadı",
          description: info?.error || "Bu bağlantı video, ses veya resim içermiyor."
        });
        return;
      }

      // Mobile / Web: strictly validate media (video/audio/image) & fetch real cover thumbnail + title
      const mobileInfo = await inspectMobileMedia(trimmedUrl, isMobile);
      if (!mobileInfo.ok || !mobileInfo.kind) {
        toast({
          variant: "warning",
          title: "Desteklenmeyen bağlantı",
          description: mobileInfo.error || "Sadece video, ses veya resim bağlantıları desteklenir."
        });
        return;
      }

      setInspected({
        url: trimmedUrl,
        directUrl: mobileInfo.directUrl,
        photos: mobileInfo.photos,
        title: mobileInfo.title || fallbackTitle,
        uploader: mobileInfo.uploader,
        platform: mobileInfo.platform || baseDetect?.platform || "Web",
        thumbnail: mobileInfo.thumbnail,
        format: mobileInfo.format ?? "mp4",
        kind: mobileInfo.kind,
        isDirectFile: Boolean(mobileInfo.isDirectFile)
      });
      triggerNativeHaptic();
    } finally {
      setInspecting(false);
    }
  };

  const handleDownload = async () => {
    if (!inspected || inspected.url !== trimmedUrl) return;
    setSubmitting(true);
    try {
      // Multi-photo post (e.g. X/Twitter carousel): download every photo cleanly
      if (inspected.photos && inspected.photos.length > 1) {
        let started = 0;
        for (let i = 0; i < inspected.photos.length; i++) {
          const photoUrl = inspected.photos[i]!;
          const res = await downloaderActions.startDownload({
            url: photoUrl,
            title: `${inspected.title} (${i + 1})`,
            platform: inspected.platform,
            thumbnail: photoUrl,
            format: "direct",
            quality: "best",
            subtitles: false,
            isDesktop
          });
          if (res.ok) started++;
        }
        if (started > 0) {
          triggerNativeHaptic();
          toast({
            variant: "success",
            title: `${started} fotoğraf İndirilenler klasörüne indiriliyor`,
            durationMs: 2200
          });
          setUrl("");
          setInspected(null);
          setThumbFailed(false);
        }
        return;
      }

      const finalFormat: DownloadFormat = inspected.isDirectFile ? "direct" : inspected.format;
      const finalQuality = finalFormat === "mp3" || finalFormat === "m4a" ? "320" : "best";
      const downloadUrl = inspected.isDirectFile && inspected.directUrl ? inspected.directUrl : inspected.url;

      const res = await downloaderActions.startDownload({
        url: downloadUrl,
        title: inspected.title,
        platform: inspected.platform,
        thumbnail: inspected.thumbnail,
        format: finalFormat,
        quality: finalQuality,
        subtitles: false,
        isDesktop
      });

      if (res.ok) {
        triggerNativeHaptic();
        toast({
          variant: "success",
          title: isDesktop ? "İndirilenler klasörüne indiriliyor" : "Cihaza indiriliyor",
          durationMs: 2000
        });
        setUrl("");
        setInspected(null);
        setThumbFailed(false);
      } else if (res.error) {
        toast({ variant: "danger", title: "İndirme başlatılamadı", description: res.error });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const liveJobs = jobs.filter(
    (j) =>
      j.status === "queued" ||
      j.status === "downloading" ||
      j.status === "processing" ||
      j.status === "error"
  );
  const errorCount = liveJobs.filter((j) => j.status === "error").length;

  const canAct = !needsTools && !inspecting && !submitting;
  const durationLabel = formatDuration(inspected?.durationSec);

  const inputAction = !hasUrlText ? (
    <Button
      variant="secondary"
      size="sm"
      leftIcon={<ClipboardPaste size={13} strokeWidth={1.8} />}
      onClick={() => void handlePaste()}
    >
      Yapıştır
    </Button>
  ) : (
    <>
      <button
        type="button"
        className="dl-input-clear"
        aria-label="Temizle"
        onClick={handleClear}
      >
        <X size={13} strokeWidth={1.9} />
      </button>
      {!isInspectedCurrent && (
        <Button
          variant="primary"
          size="sm"
          loading={inspecting}
          disabled={!canAct || !detected}
          leftIcon={<Search size={13} strokeWidth={2} />}
          onClick={() => void handleInspect()}
        >
          Araştır
        </Button>
      )}
    </>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Hızlı İndirici"
      icon={<CloudDownload size={16} strokeWidth={1.75} />}
      maxWidth={580}
    >
      <div className="dl-modal-body">
        {needsTools && (
          <div className="dl-setup-bar">
            <div className="dl-setup-copy">
              <Wrench size={14} className="dl-setup-icon" />
              <div>
                <strong>Medya motoru eksik</strong>
                <span>yt-dlp ve ffmpeg tek tıkla kurulur.</span>
              </div>
            </div>
            <Button
              variant="primary"
              size="sm"
              loading={tools.installing}
              leftIcon={<Download size={13} />}
              onClick={async () => {
                const res = await downloaderActions.installTools();
                toast({
                  variant: res.ytDlpAvailable ? "success" : "danger",
                  title: res.ytDlpAvailable ? "Medya motoru hazır" : "Kurulum tamamlanamadı",
                  description: res.installMessage
                });
              }}
            >
              Kur
            </Button>
          </div>
        )}

        {/* Single Smart Input with Embedded Right Action (Yapıştır -> Araştır -> İndir) */}
        <div className="dl-modal-input-group">
          <Input
            ref={inputRef}
            value={url}
            onChange={(e) => handleUrlChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || !canAct) return;
              if (isInspectedCurrent) {
                void handleDownload();
              } else if (detected) {
                void handleInspect();
              }
            }}
            placeholder="Video, ses veya resim linki yapıştır..."
            aria-label="İndirme bağlantısı"
            leftAddon={<Link2 size={15} strokeWidth={1.75} />}
            rightAction={inputAction}
          />

          {/* Inspected Media Preview Card (Cover Thumbnail + Info + Direct Download) */}
          {isInspectedCurrent && inspected && (
            <div className="dl-preview-card">
              <div className="dl-preview-media">
                {inspected.thumbnail && !thumbFailed ? (
                  <img
                    src={inspected.thumbnail}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="dl-preview-thumb"
                    onError={() => setThumbFailed(true)}
                  />
                ) : (
                  <div className="dl-preview-thumb-fallback" aria-hidden="true">
                    {kindIcon(inspected.kind, 20)}
                  </div>
                )}

                <div className="dl-preview-copy">
                  <strong className="dl-preview-title">{inspected.title}</strong>
                  <div className="dl-preview-meta">
                    <span className="dl-preview-kind-pill">
                      {inspected.photos && inspected.photos.length > 1
                        ? `${inspected.photos.length} Resim`
                        : kindLabel(inspected.kind)}
                    </span>
                    <span>{inspected.platform}</span>
                    {inspected.uploader && <span>· {inspected.uploader}</span>}
                    {durationLabel && <span className="dl-mono">· {durationLabel}</span>}
                    {inspected.fileSizeBytes ? (
                      <span className="dl-mono">· {formatBytes(inspected.fileSizeBytes)}</span>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="dl-preview-bar">
                <span className="dl-preview-target">
                  Hedef: <strong>{isDesktop ? "İndirilenler" : "Galeri / İndirilenler"}</strong> · En İyi Kalite
                </span>
                <Button
                  variant="primary"
                  size="sm"
                  loading={submitting}
                  disabled={!canAct}
                  leftIcon={<CloudDownload size={14} strokeWidth={1.9} />}
                  onClick={() => void handleDownload()}
                >
                  İndir
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Only Active / Error Downloads (Zero history clutter) */}
        {liveJobs.length > 0 && (
          <div className="dl-modal-queue">
            <div className="dl-modal-queue-head">
              <span>
                {liveJobs.length === 1 ? "Aktif indirme" : `${liveJobs.length} aktif indirme`}
              </span>
              {errorCount > 0 && (
                <Button
                  variant="danger"
                  size="sm"
                  leftIcon={<Trash2 size={12} />}
                  onClick={() => downloaderActions.clearFinishedJobs()}
                >
                  Hataları Temizle
                </Button>
              )}
            </div>

            <Scroll className="dl-modal-queue-scroll">
              <div className="dl-modal-queue-list">
                {liveJobs.map((job) => {
                  const isRunning =
                    job.status === "queued" || job.status === "downloading" || job.status === "processing";
                  const badge =
                    job.status === "error"
                      ? { variant: "danger" as const, label: "Hata" }
                      : { variant: "accent" as const, label: `%${job.percent}` };

                  return (
                    <div key={job.id} className="dl-modal-job">
                      <div className="dl-job-main">
                        <strong className="dl-job-title">{job.title}</strong>
                        {isRunning && (
                          <div className="dl-job-progress">
                            <Progress value={job.percent} showValue={false} />
                            <div className="dl-job-stats">
                              <span>{job.speed || "Bağlanıyor..."}</span>
                              {job.eta && <span>{job.eta}</span>}
                            </div>
                          </div>
                        )}
                        {job.status === "error" && job.error && (
                          <div className="dl-job-error">{job.error}</div>
                        )}
                      </div>

                      <div className="dl-job-right">
                        <Badge variant={badge.variant} dot>
                          {badge.label}
                        </Badge>
                        {isRunning ? (
                          <Button
                            variant="danger"
                            size="sm"
                            iconOnly
                            aria-label="İptal et"
                            onClick={() => void downloaderActions.cancelJob(job.id)}
                          >
                            <X size={14} />
                          </Button>
                        ) : (
                          <>
                            {job.status === "error" && (
                              <Button
                                variant="secondary"
                                size="sm"
                                iconOnly
                                aria-label="Tekrar dene"
                                onClick={() => {
                                  downloaderActions.removeJob(job.id);
                                  void downloaderActions.startDownload({
                                    url: job.url,
                                    title: job.title,
                                    platform: job.platform,
                                    format: job.format,
                                    quality: job.quality,
                                    subtitles: false,
                                    isDesktop
                                  });
                                }}
                              >
                                <RotateCcw size={14} />
                              </Button>
                            )}
                            <Button
                              variant="danger"
                              size="sm"
                              iconOnly
                              aria-label="Kaldır"
                              onClick={() => downloaderActions.removeJob(job.id)}
                            >
                              <X size={14} />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Scroll>
          </div>
        )}
      </div>
    </Modal>
  );
}
