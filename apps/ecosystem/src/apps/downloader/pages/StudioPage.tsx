import { useCallback, useEffect, useRef, useState } from "react";
import {
  Badge,
  Button,
  EmptyState,
  Input,
  PageHeader,
  Progress,
  SectionCard,
  SegmentedControl,
  Select,
  Tooltip,
  useToast
} from "@malik/ui";
import {
  ClipboardPaste,
  Cloud,
  Download,
  ExternalLink,
  FolderOpen,
  Loader2,
  Search,
  Trash2,
  Wrench,
  X
} from "lucide-react";
import type { DownloadFormat, DownloadQuality, MediaInspectResult } from "@malik/shared";
import { ecosystemServices } from "../../../core/services";
import type { AppRuntimeContext } from "../../../core/types";
import {
  downloaderActions,
  formatBytes,
  formatDurationSec,
  getDriveOpenUrl,
  isDrivePath,
  useDownloaderStore
} from "../store";

const FORMAT_OPTIONS = [
  { value: "mp4", label: "MP4" },
  { value: "mp3", label: "MP3" },
  { value: "m4a", label: "M4A" },
  { value: "direct", label: "Dosya" }
];

const VIDEO_QUALITIES = [
  { value: "best", label: "En İyi" },
  { value: "1080", label: "1080p" },
  { value: "720", label: "720p" },
  { value: "480", label: "480p" }
];

const AUDIO_QUALITIES = [
  { value: "320", label: "320 kbps" },
  { value: "192", label: "192 kbps" },
  { value: "128", label: "128 kbps" }
];

export function StudioPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { ready, nativeMobileReady, tools, prefs, jobs } = useDownloaderStore();
  const { toast } = useToast();

  const [url, setUrl] = useState("");
  const [inspecting, setInspecting] = useState(false);
  const [preview, setPreview] = useState<MediaInspectResult | null>(null);
  const [format, setFormat] = useState<DownloadFormat>(prefs.defaultFormat);
  const [quality, setQuality] = useState<DownloadQuality>(prefs.defaultQuality);
  const syncedDefaultsRef = useRef(false);

  const isDesktop = ctx.runtime.kind === "desktop";
  const driveMountedOnDesktop = isDesktop && Boolean(prefs.driveRoot) && isDrivePath(prefs.outputDir);
  const needsTools = isDesktop && ready && (!tools.ytDlpAvailable || !tools.ffmpegAvailable);

  useEffect(() => {
    if (!ready || syncedDefaultsRef.current) return;
    syncedDefaultsRef.current = true;
    setFormat(prefs.defaultFormat);
    setQuality(prefs.defaultQuality);
  }, [ready, prefs.defaultFormat, prefs.defaultQuality]);

  const handleFormatChange = (nextFmt: string) => {
    const f = nextFmt as DownloadFormat;
    setFormat(f);
    if (f === "mp3" || f === "m4a") {
      if (quality !== "320" && quality !== "192" && quality !== "128") {
        setQuality("192");
      }
    } else if (f === "mp4") {
      if (quality !== "best" && quality !== "1080" && quality !== "720" && quality !== "480") {
        setQuality("1080");
      }
    }
  };

  const runInspect = useCallback(
    async (targetUrl: string) => {
      if (!isDesktop) return;
      const trimmed = targetUrl.trim();
      if (!trimmed) return;
      setInspecting(true);
      setPreview(null);
      try {
        const res = await ecosystemServices.downloader.inspect(trimmed);
        setPreview(res);
        if (res.ok && res.isDirectFile) {
          setFormat("direct");
        } else if (!res.ok && res.error) {
          toast({ variant: "warning", title: "Bağlantı çözümlenemedi", description: res.error });
        }
      } finally {
        setInspecting(false);
      }
    },
    [isDesktop, toast]
  );

  const handlePaste = async () => {
    try {
      const clip = (await navigator.clipboard.readText()).trim();
      if (!clip) {
        toast({ variant: "info", title: "Pano boş" });
        return;
      }
      setUrl(clip);
      if (isDesktop && /^https?:\/\//i.test(clip)) {
        void runInspect(clip);
      }
    } catch {
      toast({ variant: "warning", title: "Panodan okunamadı", description: "Bağlantıyı alana doğrudan yapıştır." });
    }
  };

  const handleStartDownload = async () => {
    const targetUrl = (preview?.ok ? preview.url : url).trim();
    if (!/^https?:\/\//i.test(targetUrl)) {
      toast({ variant: "warning", title: "Geçerli bir link gir" });
      return;
    }

    const res = await downloaderActions.startDownload({
      url: targetUrl,
      title: preview?.ok && preview.title ? preview.title : targetUrl.replace(/^https?:\/\//i, "").slice(0, 64),
      platform: preview?.platform || "Web",
      thumbnail: preview?.thumbnail,
      format,
      quality,
      subtitles: prefs.subtitles,
      isDesktop
    });

    if (res.ok) {
      toast({
        variant: "success",
        title: "Google Drive'a indiriliyor",
        durationMs: 2200
      });
      setUrl("");
      setPreview(null);
    } else if (res.error) {
      toast({ variant: "danger", title: "İndirme başlatılamadı", description: res.error });
    }
  };

  const activeCount = jobs.filter(
    (j) => j.status === "queued" || j.status === "downloading" || j.status === "processing"
  ).length;
  const finishedCount = jobs.length - activeCount;
  const canDownload = Boolean(url.trim() || preview?.ok) && (!isDesktop || driveMountedOnDesktop);

  return (
    <div className="dl-page">
      <PageHeader
        kicker="MEDYA & DRIVE"
        title="İndirme Stüdyosu"
        description="Link yapıştır, formatı seç — dosya doğrudan Google Drive'a iner."
        badges={
          <div className="dl-head-badges">
            {isDesktop ? (
              <Badge variant={driveMountedOnDesktop ? "success" : "warning"} dot>
                {driveMountedOnDesktop ? "Drive Hazır" : "Drive Bağlı Değil"}
              </Badge>
            ) : (
              <Badge variant={nativeMobileReady ? "success" : "neutral"} dot>
                {nativeMobileReady ? "Drive Hazır" : "Hazırlanıyor"}
              </Badge>
            )}
            {activeCount > 0 && (
              <Badge variant="accent" dot>
                {activeCount} aktif
              </Badge>
            )}
          </div>
        }
      />

      {needsTools && (
        <div className="dl-setup-bar">
          <div className="dl-setup-copy">
            <Wrench size={15} className="dl-setup-icon" />
            <div>
              <strong>Medya motoru kurulumu gerekiyor</strong>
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
            {tools.installing ? "Kuruluyor..." : "Tek Tıkla Kur"}
          </Button>
        </div>
      )}

      {/* Ultra-Minimal Composer */}
      <SectionCard>
        <div className="dl-composer">
          <div className="dl-url-row">
            <div className="dl-url-input">
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && url.trim()) {
                    if (isDesktop) {
                      void runInspect(url);
                    } else {
                      void handleStartDownload();
                    }
                  }
                }}
                placeholder="YouTube, X, Instagram, TikTok veya dosya linki yapıştır..."
                aria-label="İndirme bağlantısı"
              />
            </div>
            <div className="dl-url-btns">
              <Button
                variant="secondary"
                size="md"
                leftIcon={<ClipboardPaste size={14} />}
                onClick={() => void handlePaste()}
              >
                Yapıştır
              </Button>
              {isDesktop && (
                <Button
                  variant="secondary"
                  size="md"
                  disabled={!url.trim() || inspecting}
                  leftIcon={inspecting ? <Loader2 size={14} className="dl-spin" /> : <Search size={14} />}
                  onClick={() => void runInspect(url)}
                >
                  {inspecting ? "Çözümleniyor" : "Önizle"}
                </Button>
              )}
            </div>
          </div>

          {preview?.ok && (
            <div className="dl-preview">
              {preview.thumbnail && (
                <img
                  src={preview.thumbnail}
                  alt={preview.title || "Önizleme"}
                  className="dl-preview-thumb"
                />
              )}
              <div className="dl-preview-copy">
                <div className="dl-preview-meta">
                  {preview.platform && <Badge variant="accent">{preview.platform}</Badge>}
                  {preview.durationSec ? (
                    <span className="dl-mono">{formatDurationSec(preview.durationSec)}</span>
                  ) : null}
                  {preview.fileSizeBytes ? (
                    <span className="dl-mono">{formatBytes(preview.fileSizeBytes)}</span>
                  ) : null}
                </div>
                <strong className="dl-preview-title">{preview.title}</strong>
                {preview.uploader && <span className="dl-preview-sub">{preview.uploader}</span>}
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Önizlemeyi temizle"
                onClick={() => setPreview(null)}
              >
                <X size={14} />
              </button>
            </div>
          )}

          <div className="dl-controls-row">
            <div className="dl-controls-left">
              <SegmentedControl
                value={format}
                onChange={handleFormatChange}
                options={FORMAT_OPTIONS}
              />

              {format !== "direct" && (
                <div className="dl-quality-select">
                  <Select
                    value={quality}
                    onChange={(v) => setQuality(v as DownloadQuality)}
                    options={format === "mp4" ? VIDEO_QUALITIES : AUDIO_QUALITIES}
                  />
                </div>
              )}
            </div>

            <Button
              variant="primary"
              size="md"
              className="dl-submit-btn"
              disabled={!canDownload}
              leftIcon={<Download size={14} />}
              onClick={() => void handleStartDownload()}
            >
              Drive'a İndir
            </Button>
          </div>
        </div>
      </SectionCard>

      {/* Clean Shared Queue */}
      <SectionCard
        title="İndirmeler"
        description={jobs.length > 0 ? `${activeCount} aktif · ${finishedCount} tamamlandı` : undefined}
        action={
          finishedCount > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Trash2 size={13} />}
              onClick={() => downloaderActions.clearFinishedJobs()}
            >
              Temizle
            </Button>
          ) : undefined
        }
        noPadding={jobs.length > 0}
      >
        {jobs.length === 0 ? (
          <EmptyState
            compact
            icon={<Cloud size={20} />}
            title="Henüz indirme yok"
            description="Yukarıya bir bağlantı yapıştırıp Drive'a İndir'e bas."
          />
        ) : (
          <div className="dl-queue-list">
            {jobs.map((job) => {
              const isRunning =
                job.status === "queued" || job.status === "downloading" || job.status === "processing";
              const badge =
                job.status === "completed"
                  ? { variant: "success" as const, label: "Drive'da" }
                  : job.status === "error"
                    ? { variant: "danger" as const, label: "Hata" }
                    : job.status === "canceled"
                      ? { variant: "neutral" as const, label: "İptal" }
                      : job.status === "processing"
                        ? { variant: "accent" as const, label: `%${job.percent}` }
                        : job.status === "queued" && job.percent === 0
                          ? { variant: "accent" as const, label: "Sırada" }
                          : { variant: "accent" as const, label: `%${job.percent}` };

              return (
                <div key={job.id} className="dl-job-row">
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

                    {job.status === "completed" && job.fileSizeBytes ? (
                      <div className="dl-job-stats">
                        <span>{formatBytes(job.fileSizeBytes)}</span>
                      </div>
                    ) : null}

                    {job.status === "error" && job.error && (
                      <div className="dl-job-error">{job.error}</div>
                    )}
                  </div>

                  <div className="dl-job-right">
                    <div className="dl-job-badges">
                      <Badge variant="neutral">{job.format.toUpperCase()}</Badge>
                      <Badge variant={badge.variant} dot>
                        {badge.label}
                      </Badge>
                    </div>

                    <div className="dl-job-actions">
                      {isRunning ? (
                        <Tooltip content="İptal et" placement="top">
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<X size={13} />}
                            onClick={() => void downloaderActions.cancelJob(job.id)}
                          >
                            İptal
                          </Button>
                        </Tooltip>
                      ) : (
                        <>
                          {job.status === "completed" && isDesktop && job.filePath && (
                            <>
                              <Tooltip content="Klasörde göster" placement="top">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  leftIcon={<FolderOpen size={13} />}
                                  onClick={async () => {
                                    const ok = await ecosystemServices.downloader.showInFolder(job.filePath!);
                                    if (!ok) {
                                      toast({ variant: "warning", title: "Dosya bulunamadı" });
                                    }
                                  }}
                                >
                                  Klasör
                                </Button>
                              </Tooltip>
                              <Tooltip content="Dosyayı aç" placement="top">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  leftIcon={<ExternalLink size={13} />}
                                  onClick={async () => {
                                    const err = await ecosystemServices.dialog.openPath(job.filePath!);
                                    if (err) {
                                      toast({ variant: "danger", title: "Dosya açılamadı", description: err });
                                    }
                                  }}
                                >
                                  Aç
                                </Button>
                              </Tooltip>
                            </>
                          )}
                          {job.status === "completed" && !isDesktop && (
                            <Button
                              variant="secondary"
                              size="sm"
                              leftIcon={<ExternalLink size={13} />}
                              onClick={() => {
                                window.open(
                                  job.driveWebViewLink || getDriveOpenUrl(job.title),
                                  "_blank",
                                  "noopener,noreferrer"
                                );
                              }}
                            >
                              Drive
                            </Button>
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
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
