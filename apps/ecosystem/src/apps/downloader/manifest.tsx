import { lazy } from "react";
import { CloudDownload, Download, History } from "lucide-react";
import type { EcosystemAppDefinition } from "../../core/types";
import "./downloader.css";

const loadStudioPage = () => import("./pages/StudioPage");
const loadHistoryPage = () => import("./pages/HistoryPage");

const StudioPage = lazy(async () => ({ default: (await loadStudioPage()).StudioPage }));
const HistoryPage = lazy(async () => ({ default: (await loadHistoryPage()).HistoryPage }));

const downloaderApp: EcosystemAppDefinition = {
  id: "downloader",
  kind: "page",
  name: "İndirme Stüdyosu",
  subtitle: "Medya & Drive",
  description: "Video, müzik ve dosyaları tek linkle indirip doğrudan Google Drive klasörüne aktaran medya stüdyosu",
  order: 4,
  desktopOnly: true,
  searchPlaceholder: "Sayfa ara...",
  icon: <CloudDownload size={18} strokeWidth={1.75} />,
  defaultRoute: "studio",
  navSections: [
    {
      id: "main",
      label: "İNDİRME",
      items: [
        {
          id: "studio",
          label: "İndirme Merkezi",
          description: "Link önizleme, format/kalite seçimi, Google Drive aktarımı ve canlı kuyruk",
          icon: <Download size={16} strokeWidth={1.75} className="nav-icon" />
        },
        {
          id: "history",
          label: "Geçmiş & Ayarlar",
          description: "İndirilenler arşivi, varsayılan Drive klasörü ve yt-dlp / ffmpeg motoru",
          icon: <History size={16} strokeWidth={1.75} className="nav-icon" />
        }
      ]
    }
  ],
  preloadPages() {
    void Promise.allSettled([loadStudioPage(), loadHistoryPage()]);
  },
  renderPage(routeId, ctx) {
    switch (routeId) {
      case "history":
        return <HistoryPage ctx={ctx} />;
      case "studio":
      default:
        return <StudioPage ctx={ctx} />;
    }
  }
};

export default downloaderApp;
