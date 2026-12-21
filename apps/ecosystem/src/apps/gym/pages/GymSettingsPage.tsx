import { useEffect, useState } from "react";
import { Cloud, RefreshCw, Smartphone } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Input,
  NumberInput,
  SegmentedControl,
  Switch,
  useToast
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import {
  getGymCatalogueStatus,
  refreshGymCatalogue,
  subscribeGymCatalogue,
  type GymCatalogueStatus
} from "../catalogue";
import { gymActions, useGymStore } from "../store";
import "../gym.css";

function formatCatalogueDate(iso: string | null): string {
  if (!iso) return "Henüz önbelleklenmedi";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleString("tr-TR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function GymSettingsPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { data } = useGymStore();
  const { toast } = useToast();
  const s = data.settings;
  const isMobile = ctx.runtime.kind === "mobile";
  const isDesktop = ctx.runtime.kind === "desktop";

  const [catalogueStatus, setCatalogueStatus] = useState<GymCatalogueStatus>(() =>
    getGymCatalogueStatus()
  );
  const [refreshingCatalogue, setRefreshingCatalogue] = useState(false);

  useEffect(() => {
    setCatalogueStatus(getGymCatalogueStatus());
    return subscribeGymCatalogue(() => {
      setCatalogueStatus(getGymCatalogueStatus());
    });
  }, []);

  async function handleRefreshCatalogue() {
    setRefreshingCatalogue(true);
    try {
      const res = await refreshGymCatalogue();
      setCatalogueStatus(getGymCatalogueStatus());
      if (res.ok) {
        toast({
          variant: "success",
          title: "Egzersiz kataloğu güncellendi",
          description: `${res.count.toLocaleString("tr-TR")} egzersiz çevrimdışı önbelleğe alındı.`
        });
      } else {
        toast({
          variant: "danger",
          title: "Katalog yenilenemedi",
          description: res.error || "CDN bağlantısı kurulamadı."
        });
      }
    } finally {
      setRefreshingCatalogue(false);
    }
  }

  return (
    <div className="gym-page">
      <Card
        variant="header"
        kicker="AYARLAR · SPOR STÜDYOSU"
        title="Spor Stüdyosu"
        description="Antrenman hedefleri, dinlenme sayacı uyarıları, ağırlık birimi ve cihaza özel medya tercihleri."
        badges={
          <Badge variant="neutral">
            {isMobile ? "Mobil İstemci" : isDesktop ? "Masaüstü İstemci" : "Web İstemci"}
          </Badge>
        }
      />

      <div className="gym-settings-grid">
        {/* Training & Timer */}
        <section className="gym-panel">
          <div className="gym-panel-head">
            <div>
              <h2 className="gym-panel-title">Antrenman & Görünüm</h2>
              <p className="gym-panel-desc">Hedefler, varsayılan dinlenme ve canlı ekran modu</p>
            </div>
          </div>
          <div className="gym-panel-body gym-settings-rows">
            <div className="gym-setting-row">
              <div>
                <div className="gym-setting-lbl">Haftalık Hedef</div>
                <div className="gym-setting-desc">Haftada kaç gün antrenman hedefliyorsun?</div>
              </div>
              <div className="gym-setting-ctrl">
                <NumberInput
                  value={s.weeklyGoal}
                  min={1}
                  max={7}
                  step={1}
                  suffix="gün"
                  onChange={(v) => void gymActions.updateSettings({ weeklyGoal: v })}
                />
              </div>
            </div>

            <div className="gym-setting-row">
              <div>
                <div className="gym-setting-lbl">Varsayılan Dinlenme</div>
                <div className="gym-setting-desc">Yeni hareketler için otomatik dinlenme süresi</div>
              </div>
              <div className="gym-setting-ctrl">
                <NumberInput
                  value={s.defaultRestSec}
                  min={15}
                  max={600}
                  step={15}
                  suffix="sn"
                  onChange={(v) => void gymActions.updateSettings({ defaultRestSec: v })}
                />
              </div>
            </div>

            <div className="gym-setting-row">
              <div>
                <div className="gym-setting-lbl">Ağırlık Birimi</div>
                <div className="gym-setting-desc">Tüm setler, 1RM ve vücut ölçümleri</div>
              </div>
              <SegmentedControl
                value={s.weightUnit}
                onChange={(v) =>
                  void gymActions.updateSettings({ weightUnit: v === "lb" ? "lb" : "kg" })
                }
                options={[
                  { value: "kg", label: "kg" },
                  { value: "lb", label: "lb" }
                ]}
              />
            </div>

            <div className="gym-setting-row">
              <div>
                <div className="gym-setting-lbl">Standart Bar Ağırlığı</div>
                <div className="gym-setting-desc">Plaka hesaplayıcıda varsayılan halter barı</div>
              </div>
              <div className="gym-setting-ctrl">
                <NumberInput
                  value={s.barWeightKg ?? 20}
                  min={0}
                  max={45}
                  step={2.5}
                  suffix={s.weightUnit}
                  onChange={(v) => void gymActions.updateSettings({ barWeightKg: v })}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Alerts & Platform Media */}
        <section className="gym-panel">
          <div className="gym-panel-head">
            <div>
              <h2 className="gym-panel-title">Sayaç Uyarıları & Cihaz</h2>
              <p className="gym-panel-desc">
                {isMobile
                  ? "Telefona özel titreşim, bulut video akışı ve çevrimdışı katalog"
                  : "Sesli uyarı, bulut video akışı ve çevrimdışı katalog önbelleği"}
              </p>
            </div>
          </div>
          <div className="gym-panel-body gym-settings-rows">
            <Switch
              label="Dinlenme Bitiş Sesi"
              description="Dinlenme sayacı sıfırlandığında yumuşak bildirim sesi çal"
              checked={s.restSound !== false}
              onChange={(checked) => void gymActions.updateSettings({ restSound: checked })}
            />

            {isMobile && (
              <Switch
                label="Mobil Titreşim"
                description="Dinlenme süresi dolduğunda telefonda kısa titreşim ver"
                checked={s.restVibrate !== false}
                onChange={(checked) => void gymActions.updateSettings({ restVibrate: checked })}
              />
            )}

            <div className="gym-setting-row">
              <div>
                <div className="gym-setting-lbl">Egzersiz Kataloğu Önbelleği</div>
                <div className="gym-setting-desc">
                  {catalogueStatus.count > 0
                    ? `${catalogueStatus.count.toLocaleString("tr-TR")} egzersiz yüklü`
                    : "Katalog henüz yüklenmedi"}{" "}
                  · Son güncelleme: {formatCatalogueDate(catalogueStatus.updatedAt)}
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={refreshingCatalogue}
                onClick={() => void handleRefreshCatalogue()}
              >
                <RefreshCw size={14} />
                {refreshingCatalogue ? "Yenileniyor..." : "Kataloğu Yenile"}
              </Button>
            </div>

            <div className="gym-platform-note">
              <Cloud size={16} className="gym-rest-ico" />
              <div>
                <div className="gym-setting-lbl">Bulut Video Akışı & Çevrimdışı Katalog</div>
                <div className="gym-setting-desc">
                  6.554 egzersiz videosu Hugging Face CDN üzerinden doğrudan akar; egzersiz
                  kataloğu cihazdaki IndexedDB deposunda çevrimdışı önbelleklenir.
                </div>
              </div>
            </div>

            {!isDesktop && (
              <div className="gym-field">
                <span className="gym-field-lbl">
                  <Smartphone size={13} style={{ verticalAlign: "-2px", marginRight: 5 }} />
                  Özel Video Sunucu URL (Opsiyonel)
                </span>
                <Input
                  value={s.mediaBaseUrl}
                  placeholder="https://media.example.com/gym"
                  onChange={(e) =>
                    void gymActions.updateSettings({ mediaBaseUrl: e.target.value })
                  }
                />
                <span className="gym-setting-desc">
                  Boş bırakılırsa varsayılan Hugging Face CDN kullanılır; özel sunucu adresi
                  verilirse `.mp4` videoları oradan oynatılır.
                </span>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
