import { Suspense, lazy } from "react";
import { ClipboardList } from "lucide-react";
import type { EcosystemAppDefinition } from "../../core/types";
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
    const { vault, watchingDesktop } = useMemoryStore();
    const openNotes = vault.notes.filter((n) => !n.done).length;
    const clipCount = vault.clips.length;

    if (openNotes > 0) {
      return {
        active: true,
        label: clipCount > 0 ? `${openNotes} not · ${clipCount} pano` : `${openNotes} açık not`
      };
    }
    if (clipCount > 0) {
      return {
        active: watchingDesktop,
        label: `${clipCount} pano`
      };
    }
    return { active: false };
  }
};

export default memoryToolApp;
