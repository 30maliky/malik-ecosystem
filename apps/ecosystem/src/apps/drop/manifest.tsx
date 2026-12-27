import { Suspense, lazy } from "react";
import { Wifi } from "lucide-react";
import type { EcosystemAppDefinition } from "../../core/types";
import { useDropStore } from "./store";

const DropModal = lazy(() =>
  import("./DropModal").then((m) => ({ default: m.DropModal }))
);

const dropToolApp: EcosystemAppDefinition = {
  id: "drop",
  kind: "tool",
  name: "Yerel Aktarım",
  subtitle: "İnternetsiz LAN",
  description: "Aynı Wi-Fi'da internetsiz, sınırsız boyutta tam hız (50–100 MB/s) PC ↔ Telefon dosya ve metin aktarımı",
  order: 5,
  icon: <Wifi size={17} strokeWidth={1.7} />,
  defaultRoute: "modal",
  navSections: [],
  renderPage: () => null,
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
            : `Aktif · ${status.ip ?? "LAN"}`
      };
    }
    if (savedEndpoint) {
      return { active: false, label: savedEndpoint.ip };
    }
    return { active: false };
  }
};

export default dropToolApp;
