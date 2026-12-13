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
  isDesktopWorkerOnline,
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
  { value: "best", label: "En İyi Kalite" },
  { value: "1080", label: "1080p Full HD" },
  { value: "720", label: "720p HD" },
  { value: "480", label: "480p SD" }
];

const AUDIO_QUALITIES = [
  { value: "320", label: "320 kbps (Stüdyo)" },
  { value: "192", label: "192 kbps (Standart)" },
  { value: "128", label: "128 kbps (Hafif)" }
];

export function StudioPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { ready, nativeMobileReady, tools, prefs, jobs, workerStatus } = useDownloaderStore();
  const { toast } = useToast();

  const [url, setUrl] = useState("");
  const [inspecting, setInspecting] = useState(false);
  const [preview, setPreview] = useState<MediaInspectResult | null>(null);
  const [format, setFormat] = useState<DownloadFormat>(prefs.defaultFormat);
  const [quality, setQuality] = useState<DownloadQuality>(prefs.defaultQuality);
  const syncedDefaultsRef = useRef(false);

  const isDesktop = ctx.runtime.kind === "desktop";
  const desktopOnline = isDesktopWorkerOnline(workerStatus);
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
      toast({ variant: "warning", title: "Panodan okunamadı", description: "Bağlantıyı alana doğrudan yapıştırabilirsin." });
    }
  };

  const handleStartDownload = async () => {
    const targetUrl = (preview?.ok ? preview.url : url).trim();
    if (!/^https?:\/\//i.test(targetUrl)) {
      toast({ variant: "warning", title: "Geçerli bir link gir", description: "http:// veya https:// ile başlamalı." });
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
        title: isDesktop
          ? "Google Drive'a indiriliyor"
          : nativeMobileReady
            ? "Telefonda indiriliyor · Google Drive'a aktarılacak"
            : desktopOnline
              ? "PC'ye iletildi · Google Drive'a indiriliyor"
              : "Drive kuyruğuna eklendi (PC açılınca otomatik iner)",
        durationMs: 2400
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
        description="PC veya telefondan gönderdiğin tüm medya ve dosyalar yalnızca Google Drive klasörüne kaydedilir."
        badges={
          <div className="dl-head-badges">
            {isDesktop ? (
              <Badge variant={driveMountedOnDesktop ? "success" : "warning"} dot>
                {driveMountedOnDesktop ? "Google Drive Bağlı" : "Google Drive Bulunamadı"}
              </Badge>
            ) : nativeMobileReady ? (
              <Badge variant="success" dot>
                Telefonda Hazır · Yalnızca Drive
              </Badge>
            ) : (
              <Badge variant={desktopOnline ? "success" : "accent"} dot>
                {desktopOnline ? "PC Bağlı · Drive Hazır" : "PC Bekleniyor · Kuyruk Aktif"}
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

      {/* Engine Setup Banner — Desktop only when yt-dlp or ffmpeg is missing */}
      {needsTools && (
        <div className="dl-setup-bar">
          <div className="dl-setup-copy">
            <Wrench size={15} className="dl-setup-icon" />
            <div>
              <strong>Medya motoru kurulumu gerekiyor</strong>
              <span>
                {!tools.ytDlpAvailable && !tools.ffmpegAvailable
                  ? "yt-dlp ve ffmpeg kurulu değil — tek tıkla taşınabilir olarak kurulur."
                  : !tools.ytDlpAvailable
                    ? "yt-dlp bulunamadı — tek tıkla kurulur."
                    : "ffmpeg bulunamadı — MP3 dönüştürme ve 1080p birleştirme için kurulur."}
              </span>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            disabled={tools.installing}
            leftIcon={tools.installing ? <Loader2 size={13} className="dl-spin" /> : <Download size={13} />}
            onClick={async () => {
              const res = await downloaderActions.installTools();
              if (res.ytDlpAvailable) {
                toast({
                  variant: "success",
                  title: "Medya motoru hazır",
                  description: res.ffmpegAvailable
                    ? `yt-dlp ${res.ytDlpVersion ?? ""} ve ffmpeg kuruldu.`
                    : `yt-dlp ${res.ytDlpVersion ?? ""} kuruldu.`
                });
              } else {
                toast({
                  variant: "danger",
                  title: "Kurulum tamamlanamadı",
                  description: res.installMessage
                });
              }
            }}
          >
            {tools.installing ? tools.installMessage || "Kuruluyor..." : "Tek Tıkla Kur"}
          </Button>
        </div>
      )}

      {/* Smart URL Input & Preview Card */}
      <SectionCard
        title="Yeni Drive İndirmesi"
        description="YouTube, X, Instagram, TikTok, SoundCloud veya herhangi bir doğrudan dosya bağlantısı."
      >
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
                placeholder="https://youtube.com/watch?v=... veya dosya bağlantısı yapıştır"
                aria-label="İndirme bağlantısı"
              />
            </div>
            <div className="dl-url-btns">
              <Tooltip content="Panodaki linki yapıştır" placement="top">
                <Button
                  variant="secondary"
                  size="md"
                  leftIcon={<ClipboardPaste size={14} />}
                  onClick={() => void handlePaste()}
                >
                  Yapıştır
                </Button>
              </Tooltip>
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

          {/* Live Media Preview (Desktop) */}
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

          {/* Format, Quality, Locked Drive Target & Download CTA */}
          <div className="dl-controls-row">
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

            <div className="dl-target-pill">
              <Cloud size={14} className="dl-drive-icon" />
              <span className="dl-target-path">
                {isDesktop && driveMountedOnDesktop
                  ? prefs.outputDir
                  : "Google Drive / İndirilenler"}
              </span>
              <Badge variant="success">Yalnızca Drive</Badge>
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

      {/* Live Shared Queue */}
      <SectionCard
        title="Canlı Drive Kuyruğu"
        description={
          jobs.length === 0
            ? "PC ve telefondan başlatılan tüm indirmeler burada ortak ve canlı olarak görünür."
            : `${activeCount} aktif · ${finishedCount} tamamlandı / sonlandı`
        }
        action={
          finishedCount > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Trash2 size={13} />}
              onClick={() => downloaderActions.clearFinishedJobs()}
            >
              Tamamlananları Temizle
            </Button>
          ) : undefined
        }
        noPadding={jobs.length > 0}
      >
        {jobs.length === 0 ? (
          <EmptyState
            compact
            icon={<Cloud size={20} />}
            title="Kuyruk boş"
            description="Yukarıya bir video, müzik veya dosya bağlantısı yapıştır; doğrudan Google Drive'a insin."
          />
        ) : (
          <div className="dl-queue-list">
            {jobs.map((job) => {
              const isRunning =
                job.status === "queued" || job.status === "downloading" || job.status === "processing";
              const badge =
                job.status === "completed"
                  ? { variant: "success" as const, label: "Drive'da Hazır" }
                  : job.status === "error"
                    ? { variant: "danger" as const, label: "Hata" }
                    : job.status === "canceled"
                      ? { variant: "neutral" as const, label: "İptal" }
                      : job.status === "processing"
                        ? { variant: "accent" as const, label: "Dönüştürülüyor" }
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
                          {job.eta && <span>Kalan: {job.eta}</span>}
                        </div>
                      </div>
                    )}

                    {job.status === "completed" && (
                      <div className="dl-job-stats">
                        <span>{formatBytes(job.fileSizeBytes)}</span>
                        <span>Google Drive / İndirilenler</span>
                      </div>
                    )}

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
                      <Tooltip content="İndirmeyi iptal et" placement="top">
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
                            <Tooltip content="Drive klasöründe göster" placement="top">
                              <Button
                                variant="secondary"
                                size="sm"
                                leftIcon={<FolderOpen size={13} />}
                                onClick={async () => {
                                  const ok = await ecosystemServices.downloader.showInFolder(job.filePath!);
                                  if (!ok) {
                                    toast({
                                      variant: "warning",
                                      title: "Dosya veya klasör bulunamadı",
                                      description: job.filePath
                                    });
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
                                    toast({
                                      variant: "danger",
                                      title: "Dosya açılamadı",
                                      description: err
                                    });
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
                            Drive'da Aç
                          </Button>
                        )}
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label="Listeden kaldır"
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
