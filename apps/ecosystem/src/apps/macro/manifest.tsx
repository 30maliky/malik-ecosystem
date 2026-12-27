import { Suspense, lazy } from "react";
import { MousePointerClick } from "lucide-react";
import type { EcosystemAppDefinition } from "../../core/types";
import { useMacroStore } from "./store";

const MacroModal = lazy(() =>
  import("./MacroModal").then((m) => ({ default: m.MacroModal }))
);

const macroToolApp: EcosystemAppDefinition = {
  id: "macro",
  kind: "tool",
  name: "Fare Makrosu",
  subtitle: "Sol & Sağ Tık",
  description: "Sol ve sağ tık için ayrı ayrı veya birlikte çalışabilen, özelleştirilebilir tuş ve CPS destekli arka plan makrosu",
  order: 3,
  desktopOnly: true,
  icon: <MousePointerClick size={17} strokeWidth={1.7} />,
  defaultRoute: "modal",
  navSections: [],
  renderPage: () => null,
  renderModal: (props) => (
    <Suspense fallback={null}>
      <MacroModal {...props} />
    </Suspense>
  ),
  useToolStatus: () => {
    const { running, leftActive, rightActive, config } = useMacroStore();
    if (leftActive && rightActive) return { active: true, label: "Sol + Sağ Aktif" };
    if (leftActive) return { active: true, label: `Sol Aktif · ${config.left.toggleKey}` };
    if (rightActive) return { active: true, label: `Sağ Aktif · ${config.right.toggleKey}` };
    if (running) {
      const keys = [
        config.left.enabled ? config.left.toggleKey : null,
        config.right.enabled ? config.right.toggleKey : null
      ]
        .filter(Boolean)
        .join("/");
      return { active: true, label: keys ? `Hazır · ${keys}` : "Hazır" };
    }
    return { active: false };
  }
};

export default macroToolApp;
