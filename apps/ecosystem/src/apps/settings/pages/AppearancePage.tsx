import { useEffect, useState } from "react";
import type { ThemeMode } from "@malik/shared";
import {
  SegmentedControl,
  SettingsList,
  SettingsRow,
  Switch,
  useToast
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import "../settings.css";

interface AppearancePageProps {
  ctx: AppRuntimeContext;
}

const THEME_OPTIONS = [
  { value: "light", label: "Açık" },
  { value: "dark", label: "Koyu" }
];

const STARTUP_OPTIONS = [
  { value: "hub", label: "Anasayfa (Hub)" },
  { value: "last-app", label: "Son Açık Uygulama" }
];

export function AppearancePage({ ctx }: AppearancePageProps) {
  const { toast } = useToast();
  const isDesktop = ctx.runtime.kind === "desktop";
  const [theme, setTheme] = useState<ThemeMode>(() =>
    document.documentElement.dataset.theme === "dark" ? "dark" : "light"
  );
  const [startup, setStartup] = useState<"hub" | "last-app">("hub");
  const [transitions, setTransitions] = useState(true);
  const [sidebarDefault, setSidebarDefault] = useState(true);
  const [autoLaunch, setAutoLaunch] = useState(false);
  const [autoLaunchSupported, setAutoLaunchSupported] = useState(false);
  const [closeToTray, setCloseToTray] = useState(false);
  const [closeToTraySupported, setCloseToTraySupported] = useState(false);

  useEffect(() => {
    void ctx.services.db.getPref<"hub" | "last-app">("startup-behavior").then((saved) => {
      if (saved === "hub" || saved === "last-app") setStartup(saved);
    });
    void ctx.services.db.getPref<boolean>("transitions-enabled").then((saved) => {
      if (typeof saved === "boolean") setTransitions(saved);
    });
    void ctx.services.db.getPref<boolean>("sidebar-open").then((saved) => {
      if (typeof saved === "boolean") setSidebarDefault(saved);
    });
    void ctx.services.system
      .getAutoLaunch()
      .then((res) => {
        setAutoLaunch(res.enabled);
        setAutoLaunchSupported(res.supported);
      })
      .catch(() => setAutoLaunchSupported(false));
    void ctx.services.system
      .getCloseToTray()
      .then((res) => {
        setCloseToTray(res.enabled);
        setCloseToTraySupported(res.supported);
      })
      .catch(() => setCloseToTraySupported(false));

    // Keep theme & sidebar controls synced when toggled via Topbar or keyboard shortcuts
    const observer = new MutationObserver(() => {
      setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"]
    });

    function onSidebarChanged(e: Event) {
      setSidebarDefault(Boolean((e as CustomEvent<boolean>).detail));
    }
    function onCloseToTrayChanged(e: Event) {
      setCloseToTray(Boolean((e as CustomEvent<boolean>).detail));
    }
    function onCloudPrefUpdated(e: Event) {
      const detail = (e as CustomEvent<{ key?: string; value?: unknown }>).detail;
      if (!detail?.key) return;
      if (detail.key === "startup-behavior" && (detail.value === "hub" || detail.value === "last-app")) {
        setStartup(detail.value);
      } else if (detail.key === "transitions-enabled" && typeof detail.value === "boolean") {
        setTransitions(detail.value);
      }
    }
    window.addEventListener("malik:sidebar-changed", onSidebarChanged);
    window.addEventListener("malik:close-to-tray-changed", onCloseToTrayChanged);
    window.addEventListener("malik:cloud-pref-updated", onCloudPrefUpdated);

    return () => {
      observer.disconnect();
      window.removeEventListener("malik:sidebar-changed", onSidebarChanged);
      window.removeEventListener("malik:close-to-tray-changed", onCloseToTrayChanged);
      window.removeEventListener("malik:cloud-pref-updated", onCloudPrefUpdated);
    };
  }, [ctx.services.db, ctx.services.system]);

  function handleThemeChange(next: string) {
    const mode: ThemeMode = next === "dark" ? "dark" : "light";
    setTheme(mode);
    window.dispatchEvent(new CustomEvent("malik:set-theme", { detail: mode }));
  }

  async function handleStartupChange(next: string) {
    const val: "hub" | "last-app" = next === "last-app" ? "last-app" : "hub";
    setStartup(val);
    await ctx.services.db.setPref("startup-behavior", val);
    toast({
      title: "Başlangıç tercihi kaydedildi",
      description: val === "last-app" ? "Son açık uygulama hatırlanacak." : "Açılışta Hub gösterilecek.",
      variant: "success",
      durationMs: 2000
    });
  }

  async function handleTransitionsChange(enabled: boolean) {
    setTransitions(enabled);
    await ctx.services.db.setPref("transitions-enabled", enabled);
    window.dispatchEvent(new CustomEvent("malik:set-transitions", { detail: enabled }));
  }

  async function handleSidebarChange(open: boolean) {
    setSidebarDefault(open);
    await ctx.services.db.setPref("sidebar-open", open);
    window.dispatchEvent(new CustomEvent("malik:set-sidebar", { detail: open }));
  }

  async function handleAutoLaunchChange(enabled: boolean) {
    setAutoLaunch(enabled);
    const res = await ctx.services.system.setAutoLaunch(enabled);
    if (res.ok) {
      toast({
        title: enabled ? "Başlangıçta çalıştırma açıldı" : "Başlangıçta çalıştırma kapatıldı",
        description: enabled
          ? "Windows açıldığında Malik Ecosystem otomatik başlayacak."
          : "Otomatik başlatma devre dışı bırakıldı.",
        variant: "success",
        durationMs: 2200
      });
    } else {
      setAutoLaunch(!enabled);
      toast({
        title: "Ayar güncellenemedi",
        description: res.error ?? "Bilinmeyen hata.",
        variant: "danger"
      });
    }
  }

  async function handleCloseToTrayChange(enabled: boolean) {
    setCloseToTray(enabled);
    const res = await ctx.services.system.setCloseToTray(enabled);
    if (res.ok) {
      window.dispatchEvent(new CustomEvent("malik:close-to-tray-changed", { detail: enabled }));
      toast({
        title: enabled ? "Arka planda çalışma açıldı" : "Arka planda çalışma kapatıldı",
        description: enabled
          ? "Pencereyi kapattığında (X) uygulama sistem tepsisinde çalışmaya devam eder."
          : "Pencereyi kapattığında uygulama tamamen sonlanır.",
        variant: "success",
        durationMs: 2200
      });
    } else {
      setCloseToTray(!enabled);
    }
  }

  return (
    <div className="stg-page">
      <header className="stg-head">
        <div className="stg-head-copy">
          <span className="stg-kicker">AYARLAR · GENEL</span>
          <h1 className="stg-title">Genel &amp; Görünüm</h1>
          <p className="stg-lead">
            Tüm tercihler anında Firebase hesabına kaydedilir ve telefon ile bilgisayar arasında eşitlenir.
          </p>
        </div>
      </header>

      <section className="stg-section" aria-label="Görünüm ve davranış tercihleri">
        <div className="stg-section-head">
          <div>
            <h2 className="stg-section-title">Arayüz &amp; Davranış</h2>
            <p className="stg-section-desc">Tema, başlangıç ekranı ve geçiş ayarları.</p>
          </div>
        </div>

        <div className="stg-body">
          <SettingsList>
            <SettingsRow
              label="Görünüm Teması"
              description={isDesktop ? "Kısayol olarak her yerden K tuşuna da basabilirsin." : "Tüm cihazlarında aynı tema kullanılır."}
              control={
                <SegmentedControl
                  value={theme}
                  options={THEME_OPTIONS}
                  onChange={handleThemeChange}
                />
              }
            />

            <SettingsRow
              label="Başlangıç Ekranı"
              description="Uygulama ilk açıldığında hangi ekranın yükleneceğini seç."
              control={
                <SegmentedControl
                  value={startup}
                  options={STARTUP_OPTIONS}
                  onChange={(v) => void handleStartupChange(v)}
                />
              }
            />

            <Switch
              checked={transitions}
              onChange={(v) => void handleTransitionsChange(v)}
              label="Uygulama Geçiş Animasyonu"
              description="Hub ve uygulamalar arası geçişte simetrik marka yükleyicisini göster."
            />

            {isDesktop && (
              <>
                <Switch
                  checked={sidebarDefault}
                  onChange={(v) => void handleSidebarChange(v)}
                  label="Kenar Çubuğu Açık Başlasın"
                  description="Sol menünün varsayılan açık/kapalı durumu."
                />

                <Switch
                  checked={autoLaunch}
                  disabled={!autoLaunchSupported}
                  onChange={(v) => void handleAutoLaunchChange(v)}
                  label="Windows Açılışında Başlat"
                  description="Bilgisayar açıldığında Malik Ecosystem otomatik olarak başlatılsın."
                />

                <Switch
                  checked={closeToTray}
                  disabled={!closeToTraySupported}
                  onChange={(v) => void handleCloseToTrayChange(v)}
                  label="Kapatınca Arka Planda Çalış"
                  description="Pencereyi kapattığında (X) sistem tepsisinde açık kalır; fare makrosu ve indirmeler kesilmez."
                />
              </>
            )}
          </SettingsList>
        </div>
      </section>
    </div>
  );
}
