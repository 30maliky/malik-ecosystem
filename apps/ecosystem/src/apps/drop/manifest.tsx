import { Suspense, lazy } from "react";
import { Wifi } from "lucide-react";
import type { EcosystemAppDefinition } from "../../core/types";
import { useDropStore } from "./store";

const loadDropModal = () => import("./DropModal");
const DropModal = lazy(async () => ({ default: (await loadDropModal()).DropModal }));

const dropToolApp: EcosystemAppDefinition = {
  id: "drop",
  kind: "tool",
  name: "Yerel Aktarım",
  subtitle: "İnternetsiz LAN",
  description: "Aynı Wi-Fi'da internetsiz, sınırsız boyutta tam hız (50–100 MB/s) PC ↔ Telefon dosya ve metin aktarımı",
  order: 5,
  globalShortcut: "Ctrl+Alt+C",
  icon: <Wifi size={17} strokeWidth={1.7} />,
  defaultRoute: "modal",
  navSections: [],
  renderPage: () => null,
  preloadPages: () => {
    void loadDropModal();
  },
  renderModal: (props) => (
    <Suspense fallback={null}>
      <DropModal {...props} />
    </Suspense>
  ),
  useToolStatus: () => {
    const { status, savedEndpoint } = useDropStore();
    if (status?.running) {
      return {
        active: true,
        label:
          status.connectedClients > 0
            ? `Aktif · ${status.connectedClients} cihaz`
            : "Aktif"
      };
    }
    if (savedEndpoint?.active) {
      return { active: true, label: "Aktif" };
    }
    return { active: false };
  }
};

export default dropToolApp;
