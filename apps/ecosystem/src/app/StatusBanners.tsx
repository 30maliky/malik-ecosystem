import { WifiOff, X } from "lucide-react";
import { Button } from "@malik/ui";
import { applyPendingMobileOta } from "../lib/mobileOta";
import { applyPwaUpdate } from "../lib/updater";

export interface UpdateBannerData {
  kind: "pwa" | "desktop" | "mobile";
  label: string;
  actionLabel: string;
  url?: string;
}

export interface StatusBannersProps {
  showOffline: boolean;
  onDismissOffline: () => void;
  updateBanner: UpdateBannerData | null;
  onDismissUpdate: () => void;
}

/** Çevrimdışı mod ve arka plan güncelleme bildirim şeritleri. */
export function StatusBanners({
  showOffline,
  onDismissOffline,
  updateBanner,
  onDismissUpdate
}: StatusBannersProps) {
  return (
    <>
      {showOffline && (
        <div className="panel app-offline-pill" role="status" aria-live="polite">
          <WifiOff size={14} strokeWidth={1.85} className="app-offline-icon" aria-hidden="true" />
          <span className="app-update-text">Çevrimdışı mod — yerel önbellekten çalışıyor</span>
          <button
            type="button"
            className="app-update-close"
            onClick={onDismissOffline}
            aria-label="Çevrimdışı bildirimini kapat"
          >
            <X size={12} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}

      {updateBanner && (
        <div className="panel app-update-pill" role="status" aria-live="polite">
          <span className="status-dot dot-online" aria-hidden="true" />
          <span className="app-update-text">{updateBanner.label}</span>
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              if (updateBanner.kind === "pwa") {
                applyPwaUpdate();
              } else if (updateBanner.kind === "desktop") {
                void window.malikDesktop?.updater?.install();
              } else if (updateBanner.kind === "mobile") {
                void applyPendingMobileOta();
              } else if (updateBanner.url) {
                window.open(updateBanner.url, "_blank", "noopener,noreferrer");
              }
            }}
          >
            {updateBanner.actionLabel}
          </Button>
          <button
            type="button"
            className="app-update-close"
            onClick={onDismissUpdate}
            aria-label="Bildirimi kapat"
          >
            <X size={12} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
