import { useMemo } from "react";
import {
  Badge,
  Button,
  DataTable,
  PageHeader,
  SectionCard,
  Select,
  SettingsList,
  SettingsRow,
  Switch,
  useConfirm,
  useToast,
  type DataTableColumn
} from "@malik/ui";
import {
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Loader2,
  RefreshCw,
  Trash2
} from "lucide-react";
import type { DownloadFormat, DownloadQuality } from "@malik/shared";
import { ecosystemServices } from "../../../core/services";
import type { AppRuntimeContext } from "../../../core/types";
import {
  downloaderActions,
  formatBytes,
  getDriveOpenUrl,
  isDrivePath,
  useDownloaderStore,
  type DownloadItem
} from "../store";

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
                void navigator.clipboard.writeText(row.url);
                toast({ variant: "info", title: "Bağlantı kopyalandı", durationMs: 1500 });
              }}
            >
              Link
            </Button>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Download size={13} />}
              onClick={async () => {
                await downloaderActions.startDownload({
                  url: row.url,
                  title: row.title,
                  platform: row.platform,
                  thumbnail: row.thumbnail,
                  format: row.format,
                  quality: row.quality,
                  subtitles: prefs.subtitles,
                  isDesktop
                });
                ctx.navigate("studio");
              }}
            >
              Tekrar
            </Button>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<Trash2 size={13} />}
              onClick={() => void downloaderActions.removeHistoryItem(row.id)}
            />
          </div>
        )
      }
    ],
    [ctx, isDesktop, prefs.subtitles, toast]
  );

  const driveMounted = isDesktop && Boolean(prefs.driveRoot) && isDrivePath(prefs.outputDir);

  return (
    <div className="dl-page">
      <PageHeader
        kicker="ARŞİV & DRIVE"
        title="Geçmiş ve Ayarlar"
        description="PC ve telefondan indirilen tüm dosyaların ortak Google Drive arşivi ve tercihleri."
      />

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
        emptyDescription="İndirme Merkezi'nden bir medya veya dosya indirdiğinde kayıtları burada listelenir."
      />

      <SectionCard
        title="Drive Hedefi & Tercihler"
        description="Tüm indirmeler yalnızca Google Drive'a kaydedilir; başka yerel klasörlere dosya bırakılmaz."
        noPadding
      >
        <SettingsList>
          <SettingsRow
            label="Hedef Depolama (Kilitli)"
            description={
              driveMounted
                ? prefs.outputDir
                : "Google Drive / İndirilenler (tüm cihazlardan ortak erişim)"
            }
            control={
              <div className="dl-row-actions">
                <Badge variant="success" dot>
                  Yalnızca Google Drive
                </Badge>
                {isDesktop && driveMounted ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<FolderOpen size={13} />}
                    onClick={() => void ecosystemServices.dialog.openPath(prefs.outputDir)}
                  >
                    Klasörü Aç
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Cloud size={13} />}
                    onClick={() => {
                      window.open(getDriveOpenUrl("İndirilenler"), "_blank", "noopener,noreferrer");
                    }}
                  >
                    Drive'ı Aç
                  </Button>
                )}
              </div>
            }
          />

          <SettingsRow
            label="Varsayılan Format & Kalite"
            description="Yeni indirmelerde otomatik seçili gelecek format."
            control={
              <div className="dl-row-actions">
                <Select
                  value={prefs.defaultFormat}
                  onChange={(v) => void downloaderActions.updatePrefs({ defaultFormat: v as DownloadFormat })}
                  options={[
                    { value: "mp4", label: "Video (MP4)" },
                    { value: "mp3", label: "Ses (MP3)" },
                    { value: "m4a", label: "Ses (M4A)" },
                    { value: "direct", label: "Dosya" }
                  ]}
                />
                <Select
                  value={prefs.defaultQuality}
                  onChange={(v) => void downloaderActions.updatePrefs({ defaultQuality: v as DownloadQuality })}
                  options={[
                    { value: "best", label: "En İyi" },
                    { value: "1080", label: "1080p" },
                    { value: "720", label: "720p" },
                    { value: "480", label: "480p" },
                    { value: "320", label: "320k" },
                    { value: "192", label: "192k" },
                    { value: "128", label: "128k" }
                  ]}
                />
              </div>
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
      </SectionCard>
    </div>
  );
}
