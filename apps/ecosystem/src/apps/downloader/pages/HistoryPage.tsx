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
  FolderOpen,
  HardDrive,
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
  isDrivePath,
  useDownloaderStore,
  type DownloadItem
} from "../store";

type HistoryRow = DownloadItem & Record<string, unknown>;

export function HistoryPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { history, prefs, tools } = useDownloaderStore();
  const { toast } = useToast();
  const confirm = useConfirm();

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
        render: (row) => (
          <Badge variant={row.isDriveTarget ? "success" : "neutral"} dot>
            {row.isDriveTarget ? "Google Drive" : "Yerel"}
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
            {(row.filePath || row.outputDir) && (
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
                  outputDir: prefs.outputDir || row.outputDir,
                  subtitles: prefs.subtitles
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
    [ctx, prefs.outputDir, prefs.subtitles, toast]
  );

  const isDrive = isDrivePath(prefs.outputDir);

  return (
    <div className="dl-page">
      <PageHeader
        kicker="ARŞİV & MOTOR"
        title="Geçmiş ve Ayarlar"
        description="Tüm indirilen dosyaların geçmişi, Google Drive hedefi ve medya motoru yönetimi."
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
          { id: "mp4", label: "Video (MP4)", predicate: (r) => r.format === "mp4" },
          { id: "mp3", label: "Ses (MP3)", predicate: (r) => r.format === "mp3" },
          { id: "m4a", label: "Ses (M4A)", predicate: (r) => r.format === "m4a" },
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
                    "İndirme geçmişi listesindeki tüm kayıtlar silinir. Diskteki veya Drive'daki dosyalarına dokunulmaz.",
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
        title="Varsayılan Hedef & Medya Motoru"
        description="Google Drive klasörü otomatik algılanır; indirilen dosyalar Drive for Desktop tarafından anında buluta aktarılır."
        noPadding
      >
        <SettingsList>
          <SettingsRow
            label="Varsayılan İndirme Klasörü"
            description={prefs.outputDir || "Henüz klasör seçilmedi (sistem İndirilenler kullanılır)."}
            control={
              <div className="dl-row-actions">
                <Badge variant={isDrive ? "success" : "neutral"} dot>
                  {isDrive ? "Google Drive" : "Yerel"}
                </Badge>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={isDrive ? <Cloud size={13} /> : <HardDrive size={13} />}
                  onClick={async () => {
                    const picked = await ecosystemServices.dialog.openFolder("Varsayılan İndirme Klasörü");
                    if (picked) {
                      await downloaderActions.updatePrefs({ outputDir: picked });
                      toast({ variant: "success", title: "Varsayılan klasör kaydedildi" });
                    }
                  }}
                >
                  Klasör Seç
                </Button>
                {prefs.outputDir && (
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<FolderOpen size={13} />}
                    onClick={() => void ecosystemServices.dialog.openPath(prefs.outputDir)}
                  >
                    Aç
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

          <SettingsRow
            label="Medya Motoru (yt-dlp & ffmpeg)"
            description={
              tools.ytDlpAvailable
                ? `yt-dlp ${tools.ytDlpVersion ?? "hazır"} · ffmpeg ${tools.ffmpegAvailable ? "hazır" : "kurulu değil"}`
                : "Henüz kurulmadı — taşınabilir olarak hubs/downloader/bin/ içine kurulur."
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
