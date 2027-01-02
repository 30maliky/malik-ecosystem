import { Suspense, lazy } from "react";
import { ClipboardList } from "lucide-react";
import type { EcosystemAppDefinition } from "../../core/types";
import { getClientRuntime } from "../../lib/runtime";
import { useMemoryStore } from "./store";

const loadMemoryModal = () => import("./MemoryModal");
const MemoryModal = lazy(async () => ({ default: (await loadMemoryModal()).MemoryModal }));

const memoryToolApp: EcosystemAppDefinition = {
  id: "memory",
  kind: "tool",
  name: "Hafıza",
  subtitle: "Pano & Not",
  description:
    "PC ve telefonda bulut senkron kalıcı pano geçmişi, hızlı görevler ve unutulmaması gereken notlar",
  order: 6,
  globalShortcut: "Ctrl+Alt+V",
  icon: <ClipboardList size={17} strokeWidth={1.7} />,
  defaultRoute: "modal",
  navSections: [],
  renderPage: () => null,
  preloadPages: () => {
    void loadMemoryModal();
  },
  renderModal: (props) => (
    <Suspense fallback={null}>
      <MemoryModal {...props} />
    </Suspense>
  ),
  useToolStatus: () => {
    const { watchingDesktop, watchingMobile } = useMemoryStore();
    const kind = getClientRuntime().kind;

    if (kind === "desktop" && watchingDesktop) {
      return { active: true, label: "İzleniyor" };
    }
    if (kind === "mobile" && watchingMobile) {
      return { active: true, label: "İzleniyor" };
    }
    return { active: false };
  }
};

export default memoryToolApp;
