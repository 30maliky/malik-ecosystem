import { useMemo } from "react";
import {
  Badge,
  Button,
  Card,
  DataTable,
  Select,
  SettingsList,
  SettingsRow,
  Switch,
  useConfirm,
  useToast,
  type DataTableColumn
} from "@malik/ui";
import {
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Loader2,
  RefreshCw,
  Trash2
} from "lucide-react";
import { ecosystemServices } from "../../../core/services";
import type { AppRuntimeContext } from "../../../core/types";
import {
  downloaderActions,
  formatBytes,
  getDriveOpenUrl,
  useDownloaderStore,
  type DownloadItem
} from "../store";
import "../downloader.css";

type HistoryRow = DownloadItem & Record<string, unknown>;

export function HistoryPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { history, prefs, tools } = useDownloaderStore();
  const { toast } = useToast();
  const confirm = useConfirm();
  const isDesktop = ctx.runtime.kind === "desktop";

  const rows = useMemo<HistoryRow[]>(() => history as HistoryRow[], [history]);

  const columns = useMemo<DataTableColumn<HistoryRow>[]>(
    () => [
      {
        key: "title",
        header: "Dosya / Medya",
        sortable: true,
        render: (row) => (
          <div className="dl-hist-title-cell">
            <strong>{row.title}</strong>
            <span>{row.platform}</span>
          </div>
        )
      },
      {
        key: "format",
        header: "Format",
        sortable: true,
        render: (row) => (
          <Badge variant="neutral">
            {row.format.toUpperCase()}
            {row.format !== "direct" ? ` · ${row.quality}` : ""}
          </Badge>
        )
      },
      {
        key: "fileSizeBytes",
        header: "Boyut",
        sortable: true,
        render: (row) => <span className="dl-mono">{formatBytes(row.fileSizeBytes)}</span>
      },
      {
        key: "isDriveTarget",
        header: "Hedef",
        render: () => (
          <Badge variant="success" dot>
            Google Drive
          </Badge>
        )
      },
      {
        key: "createdAt",
        header: "Tarih",
        sortable: true,
        render: (row) => (
          <span className="dl-mono">
            {new Date(row.completedAt || row.createdAt).toLocaleString("tr-TR", {
              day: "2-digit",
              month: "short",
              hour: "2-digit",
              minute: "2-digit"
            })}
          </span>
        )
      },
      {
        key: "actions",
        header: "",
        align: "right",
        render: (row) => (
          <div className="dl-row-actions">
            {isDesktop ? (
              (row.filePath || row.outputDir) && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<FolderOpen size={13} />}
                  onClick={async () => {
                    const target = row.filePath || row.outputDir;
                    const ok = await ecosystemServices.downloader.showInFolder(target);
                    if (!ok) {
                      toast({
                        variant: "warning",
                        title: "Dosya veya klasör bulunamadı",
                        description: target
                      });
                    }
                  }}
                >
                  Klasör
                </Button>
              )
            ) : (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<ExternalLink size={13} />}
                onClick={() => {
                  window.open(
                    row.driveWebViewLink || getDriveOpenUrl(row.title),
                    "_blank",
                    "noopener,noreferrer"
                  );
                }}
              >
                Drive
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Copy size={13} />}
              onClick={() => {
                void navigator.clipboard
                  .writeText(row.url)
                  .then(() => {
                    toast({ variant: "info", title: "Bağlantı kopyalandı", durationMs: 1500 });
                  })
                  .catch(() => {
                    toast({ variant: "warning", title: "Pano erişimi reddedildi" });
                  });
              }}
            >
              Link
            </Button>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Download size={13} />}
              onClick={async () => {
                const res = await downloaderActions.startDownload({
                  url: row.url,
                  title: row.title,
                  platform: row.platform,
                  thumbnail: row.thumbnail,
                  format: row.format,
                  quality: row.quality,
                  subtitles: prefs.subtitles,
                  isDesktop
                });
                toast({
                  variant: res.ok ? "success" : "danger",
                  title: res.ok ? "Tekrar indiriliyor" : "İndirme başlatılamadı",
                  description: res.ok ? row.title : res.error
                });
              }}
            >
              Tekrar
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Geçmişten sil"
              leftIcon={<Trash2 size={13} />}
              onClick={() => void downloaderActions.removeHistoryItem(row.id)}
            />
          </div>
        )
      }
    ],
    [isDesktop, prefs.subtitles, toast]
  );

  return (
    <div className="dl-page">
      <Card
        variant="header"
        kicker="ARAÇ AYARLARI"
        title="Hızlı İndirici"
        description="Video/ses kalitesi, altyazı tercihleri ve Google Drive indirme geçmişi."
      />

      <section className="ui-section-card">
        <div className="ui-section-card-head">
          <div className="ui-section-card-titles">
            <h2 className="ui-section-card-title">Tercihler</h2>
          </div>
        </div>
        <div className="ui-section-card-flush">
          <SettingsList>
          <SettingsRow
            label="Video Kalitesi"
            description="Video bağlantıları otomatik olarak bu çözünürlükte MP4 indirilir."
            control={
              <Select
                value={prefs.videoQuality}
                onChange={(v) =>
                  void downloaderActions.updatePrefs({
                    videoQuality: v as "best" | "1080" | "720" | "480"
                  })
                }
                options={[
                  { value: "best", label: "En İyi Kalite" },
                  { value: "1080", label: "1080p Full HD" },
                  { value: "720", label: "720p HD" },
                  { value: "480", label: "480p SD" }
                ]}
              />
            }
          />

          <SettingsRow
            label="Ses Kalitesi"
            description="Müzik ve ses bağlantıları otomatik olarak bu kalitede MP3 indirilir."
            control={
              <Select
                value={prefs.audioQuality}
                onChange={(v) =>
                  void downloaderActions.updatePrefs({
                    audioQuality: v as "320" | "192" | "128"
                  })
                }
                options={[
                  { value: "320", label: "320 kbps (Stüdyo)" },
                  { value: "192", label: "192 kbps (Standart)" },
                  { value: "128", label: "128 kbps (Hafif)" }
                ]}
              />
            }
          />

          {isDesktop && (
            <SettingsRow
              label="Medya Motoru (yt-dlp & ffmpeg)"
              description={
                tools.ytDlpAvailable
                  ? `yt-dlp ${tools.ytDlpVersion ?? "hazır"} · ffmpeg ${tools.ffmpegAvailable ? "hazır" : "kurulu değil"}`
                  : "Henüz kurulmadı — taşınabilir olarak kurulur."
              }
              control={
                <div className="dl-row-actions">
                  <Badge variant={tools.ytDlpAvailable ? "success" : "warning"} dot>
                    {tools.ytDlpAvailable ? "yt-dlp Hazır" : "Eksik"}
                  </Badge>
                  <Badge variant={tools.ffmpegAvailable ? "success" : "neutral"} dot>
                    {tools.ffmpegAvailable ? "ffmpeg Hazır" : "ffmpeg Yok"}
                  </Badge>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={tools.installing}
                    leftIcon={tools.installing ? <Loader2 size={13} className="dl-spin" /> : <RefreshCw size={13} />}
                    onClick={async () => {
                      const res = await downloaderActions.installTools();
                      toast({
                        variant: res.ytDlpAvailable ? "success" : "warning",
                        title: res.ytDlpAvailable ? "Motor doğrulandı" : "Motor kurulamadı",
                        description: res.installMessage
                      });
                    }}
                  >
                    {tools.installing ? "Kuruluyor..." : "Kur / Doğrula"}
                  </Button>
                </div>
              }
            />
          )}
        </SettingsList>

        <div className="dl-pref-switch">
          <Switch
            label="Altyazı İndir (TR / EN)"
            description="Videolarda Türkçe veya İngilizce altyazı varsa otomatik olarak yanına indirir."
            checked={prefs.subtitles}
            onChange={(checked) => void downloaderActions.updatePrefs({ subtitles: checked })}
          />
        </div>
        </div>
      </section>

      <DataTable<HistoryRow>
        data={rows}
        columns={columns}
        rowKey={(r) => r.id}
        searchable
        searchPlaceholder="Başlık, platform veya format ara..."
        searchFilter={(r, q) =>
          `${r.title} ${r.platform} ${r.format}`.toLowerCase().includes(q.toLowerCase())
        }
        filters={[
          { id: "mp4", label: "MP4", predicate: (r) => r.format === "mp4" },
          { id: "mp3", label: "MP3", predicate: (r) => r.format === "mp3" },
          { id: "m4a", label: "M4A", predicate: (r) => r.format === "m4a" },
          { id: "direct", label: "Dosya", predicate: (r) => r.format === "direct" }
        ]}
        toolbarRight={
          rows.length > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Trash2 size={13} />}
              onClick={async () => {
                const ok = await confirm({
                  title: "Geçmişi temizle",
                  description:
                    "İndirme geçmişi listesindeki tüm kayıtlar silinir. Google Drive'daki dosyalarına dokunulmaz.",
                  confirmLabel: "Geçmişi Temizle",
                  danger: true
                });
                if (ok) {
                  await downloaderActions.clearHistory();
                  toast({ variant: "info", title: "İndirme geçmişi temizlendi" });
                }
              }}
            >
              Geçmişi Temizle
            </Button>
          ) : undefined
        }
        emptyTitle="Henüz indirme geçmişi yok"
        emptyDescription="Hızlı İndirici'den bir medya veya dosya indirdiğinde kayıtları burada listelenir."
      />
    </div>
  );
}
