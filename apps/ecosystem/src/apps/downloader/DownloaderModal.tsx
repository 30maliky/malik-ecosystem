import { useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  Button,
  Input,
  Modal,
  Progress,
  ScrollArea,
  Tooltip,
  useToast
} from "@malik/ui";
import {
  ClipboardPaste,
  CloudDownload,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Music,
  RotateCcw,
  Settings2,
  Trash2,
  Wrench,
  X
} from "lucide-react";
import type { DownloadFormat } from "@malik/shared";
import { ecosystemServices } from "../../core/services";
import type { ToolModalProps } from "../../core/types";
import { getClientRuntime } from "../../lib/runtime";
import { detectMediaFromUrl, type DetectedMediaKind } from "./detectMedia";
import { readNativeMobileClipboard, triggerNativeHaptic } from "./nativeBridge";
import {
  downloaderActions,
  isDrivePath,
  useDownloaderStore
} from "./store";
import "./downloader.css";

function kindIcon(kind: DetectedMediaKind) {
  switch (kind) {
    case "video":
      return <Film size={13} />;
    case "audio":
      return <Music size={13} />;
    case "image":
      return <ImageIcon size={13} />;
    default:
      return <FileText size={13} />;
  }
}

export function DownloaderModal({ open, onClose, openApp }: ToolModalProps) {
  const { ready, nativeMobileReady, incomingSharedUrl, tools, prefs, jobs } = useDownloaderStore();
  const { toast } = useToast();

  const [url, setUrl] = useState("");
  const [overrideFormat, setOverrideFormat] = useState<DownloadFormat | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open && incomingSharedUrl) {
      setUrl(incomingSharedUrl);
      setOverrideFormat(null);
      downloaderActions.setIncomingSharedUrl(null);
      triggerNativeHaptic();
    }
  }, [open, incomingSharedUrl]);

  const isDesktop = getClientRuntime().kind === "desktop";
  const driveMountedOnDesktop = isDesktop && Boolean(prefs.driveRoot) && isDrivePath(prefs.outputDir);
  const needsTools = isDesktop && ready && (!tools.ytDlpAvailable || !tools.ffmpegAvailable);

  const detected = useMemo(() => {
    return detectMediaFromUrl(url, prefs.videoQuality, prefs.audioQuality);
  }, [url, prefs.videoQuality, prefs.audioQuality]);

  const effectiveFormat: DownloadFormat = overrideFormat ?? detected?.format ?? "mp4";
  const canToggleAudioVideo = detected && detected.format !== "direct";

  const handleUrlChange = (next: string) => {
    setUrl(next);
    setOverrideFormat(null);
  };

  const handlePaste = async () => {
    try {
      // On Android Super Shell, read directly from native ClipboardManager (never blocked by WebView)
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

  const handleDownload = async () => {
    const trimmed = url.trim();
    if (!/^https?:\/\//i.test(trimmed)) {
      toast({ variant: "warning", title: "Geçerli bir link yapıştır" });
      return;
    }

    setSubmitting(true);
    try {
      let finalFormat: DownloadFormat = effectiveFormat;
      let finalTitle =
        detected?.suggestedFileName ||
        trimmed.replace(/^https?:\/\//i, "").replace(/\/+$/, "").slice(0, 64);
      let finalPlatform = detected?.platform || "Web";
      let finalThumbnail: string | undefined;

      // On Desktop, quick smart-inspect when format wasn't explicitly overridden and isn't already a direct file
      if (isDesktop && !overrideFormat && detected?.format !== "direct") {
        const info = await ecosystemServices.downloader.inspect(trimmed).catch(() => null);
        if (info?.ok) {
          if (info.title) finalTitle = info.title;
          if (info.platform) finalPlatform = info.platform;
          if (info.thumbnail) finalThumbnail = info.thumbnail;
          if (info.isDirectFile) finalFormat = "direct";
        }
      }

      const finalQuality =
        finalFormat === "mp3" || finalFormat === "m4a"
          ? prefs.audioQuality
          : prefs.videoQuality;

      const res = await downloaderActions.startDownload({
        url: trimmed,
        title: finalTitle,
        platform: finalPlatform,
        thumbnail: finalThumbnail,
        format: finalFormat,
        quality: finalQuality,
        subtitles: prefs.subtitles,
        isDesktop
      });

      if (res.ok) {
        triggerNativeHaptic();
        toast({
          variant: "success",
          title: "Google Drive'a indiriliyor",
          durationMs: 2000
        });
        setUrl("");
        setOverrideFormat(null);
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
  const canDownload = Boolean(detected) && !submitting && (!isDesktop || driveMountedOnDesktop);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Hızlı İndirici"
      icon={<CloudDownload size={16} strokeWidth={1.75} />}
      maxWidth={560}
      footer={
        <div className="dl-modal-footer">
          <div className="dl-modal-status">
            {isDesktop ? (
              <Badge variant={driveMountedOnDesktop ? "success" : "warning"} dot>
                {driveMountedOnDesktop ? "Drive Hazır" : "Drive Bağlı Değil"}
              </Badge>
            ) : (
              <Badge variant={nativeMobileReady ? "success" : "neutral"} dot>
                {nativeMobileReady ? "Drive Hazır" : "Hazırlanıyor"}
              </Badge>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Settings2 size={14} />}
            onClick={() => openApp("settings", "downloader")}
          >
            Ayarlar & Geçmiş
          </Button>
        </div>
      }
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
              disabled={tools.installing}
              leftIcon={tools.installing ? <Loader2 size={13} className="dl-spin" /> : <Download size={13} />}
              onClick={async () => {
                const res = await downloaderActions.installTools();
                toast({
                  variant: res.ytDlpAvailable ? "success" : "danger",
                  title: res.ytDlpAvailable ? "Medya motoru hazır" : "Kurulum tamamlanamadı",
                  description: res.installMessage
                });
              }}
            >
              {tools.installing ? "Kuruluyor..." : "Kur"}
            </Button>
          </div>
        )}

        {/* Single-Row Smart Input + Download CTA */}
        <div className="dl-modal-input-group">
          <div className="dl-modal-input-row">
            <div className="dl-url-input">
              <Input
                ref={inputRef}
                value={url}
                onChange={(e) => handleUrlChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canDownload) {
                    void handleDownload();
                  }
                }}
                placeholder="Video, ses, resim veya dosya linki yapıştır..."
                aria-label="İndirme bağlantısı"
              />
            </div>
            <Tooltip content="Panodan yapıştır" placement="top">
              <Button
                variant="secondary"
                size="md"
                leftIcon={<ClipboardPaste size={14} />}
                onClick={() => void handlePaste()}
              >
                Yapıştır
              </Button>
            </Tooltip>
            <Button
              variant="primary"
              size="md"
              className="dl-modal-dl-btn"
              disabled={!canDownload}
              leftIcon={submitting ? <Loader2 size={14} className="dl-spin" /> : <CloudDownload size={15} />}
              onClick={() => void handleDownload()}
            >
              {submitting ? "Başlatılıyor" : "İndir"}
            </Button>
          </div>

          {detected && (
            <div className="dl-detect-bar">
              <div className="dl-detect-info">
                <span className="dl-detect-pill">
                  {kindIcon(
                    effectiveFormat === "mp3" || effectiveFormat === "m4a"
                      ? "audio"
                      : detected.kind
                  )}
                  <span>
                    {effectiveFormat === "mp3"
                      ? "Ses · MP3"
                      : effectiveFormat === "mp4"
                        ? "Video · MP4"
                        : detected.label}
                  </span>
                </span>
                <span className="dl-detect-platform">{detected.platform} · Google Drive / İndirilenler</span>
              </div>

              {canToggleAudioVideo && (
                <button
                  type="button"
                  className="dl-detect-switch"
                  onClick={() =>
                    setOverrideFormat(effectiveFormat === "mp3" ? "mp4" : "mp3")
                  }
                >
                  {effectiveFormat === "mp3" ? "Video (MP4) indir" : "Sadece ses (MP3)"}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Only Active / Error Downloads (Completed history lives in Ayarlar -> Hızlı İndirici) */}
        {liveJobs.length > 0 && (
          <div className="dl-modal-queue">
            <div className="dl-modal-queue-head">
              <span>
                {liveJobs.length === 1 ? "Aktif indirme" : `${liveJobs.length} aktif indirme`}
              </span>
              {errorCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<Trash2 size={12} />}
                  onClick={() => downloaderActions.clearFinishedJobs()}
                >
                  Hataları Temizle
                </Button>
              )}
            </div>

            <ScrollArea className="dl-modal-queue-scroll">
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
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="İptal et"
                            onClick={() => void downloaderActions.cancelJob(job.id)}
                          >
                            <X size={14} />
                          </button>
                        ) : (
                          <>
                            {job.status === "error" && (
                              <button
                                type="button"
                                className="icon-btn"
                                aria-label="Tekrar dene"
                                onClick={() => {
                                  downloaderActions.removeJob(job.id);
                                  void downloaderActions.startDownload({
                                    url: job.url,
                                    title: job.title,
                                    platform: job.platform,
                                    format: job.format,
                                    quality: job.quality,
                                    subtitles: prefs.subtitles,
                                    isDesktop
                                  });
                                }}
                              >
                                <RotateCcw size={14} />
                              </button>
                            )}
                            <button
                              type="button"
                              className="icon-btn"
                              aria-label="Kaldır"
                              onClick={() => downloaderActions.removeJob(job.id)}
                            >
                              <X size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          </div>
        )}
      </div>
    </Modal>
  );
}
