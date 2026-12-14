import { CloudDownload } from "lucide-react";
import type { EcosystemAppDefinition } from "../../core/types";
import { DownloaderModal } from "./DownloaderModal";
import { useDownloaderStore } from "./store";

const downloaderToolApp: EcosystemAppDefinition = {
  id: "downloader",
  kind: "tool",
  name: "Hızlı İndirici",
  subtitle: "Medya & Drive",
  description: "Video, ses, resim veya dosyaları türünü otomatik algılayıp doğrudan Google Drive'a indirir",
  order: 4,
  icon: <CloudDownload size={17} strokeWidth={1.7} />,
  defaultRoute: "modal",
  navSections: [],
  renderPage: () => null,
  renderModal: (props) => <DownloaderModal {...props} />,
  useToolStatus: () => {
    const { jobs } = useDownloaderStore();
    const active = jobs.filter(
      (j) => j.status === "queued" || j.status === "downloading" || j.status === "processing"
    );
    if (active.length > 0) {
      const avg = Math.round(active.reduce((sum, j) => sum + (j.percent || 0), 0) / active.length);
      return {
        active: true,
        label: active.length === 1 ? `İndiriliyor · %${avg}` : `${active.length} aktif · %${avg}`
      };
    }
    return { active: false };
  }
};

export default downloaderToolApp;
