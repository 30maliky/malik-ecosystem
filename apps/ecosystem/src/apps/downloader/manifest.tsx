import { Suspense, lazy } from "react";
import { CloudDownload } from "lucide-react";
import type { EcosystemAppDefinition } from "../../core/types";
import { useDownloaderStore } from "./store";

const DownloaderModal = lazy(() =>
  import("./DownloaderModal").then((m) => ({ default: m.DownloaderModal }))
);

const downloaderToolApp: EcosystemAppDefinition = {
  id: "downloader",
  kind: "tool",
  name: "Hızlı İndirici",
  subtitle: "Medya & Dosya",
  description: "Video, ses, resim veya dosyaları en iyi kalitede doğrudan cihazına indirir",
  order: 4,
  icon: <CloudDownload size={17} strokeWidth={1.7} />,
  defaultRoute: "modal",
  navSections: [],
  renderPage: () => null,
  renderModal: (props) => (
    <Suspense fallback={null}>
      <DownloaderModal {...props} />
    </Suspense>
  ),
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
