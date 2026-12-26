import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import {
  Button,
  NumberInput,
  SegmentedControl,
  SettingsList,
  SettingsRow,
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

export function GymSettingsPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { data } = useGymStore();
  const { toast } = useToast();
  const s = data.settings;
  const isMobile = ctx.runtime.kind === "mobile";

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
          description: `${res.count.toLocaleString("tr-TR")} egzersiz önbelleğe alındı.`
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
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <SettingsList>
        <SettingsRow
          label="Haftalık Hedef"
          control={
            <NumberInput
              value={s.weeklyGoal}
              min={1}
              max={7}
              step={1}
              suffix="gün"
              onChange={(v) => void gymActions.updateSettings({ weeklyGoal: v })}
            />
          }
        />
        <SettingsRow
          label="Varsayılan Dinlenme"
          control={
            <NumberInput
              value={s.defaultRestSec}
              min={15}
              max={600}
              step={15}
              suffix="sn"
              onChange={(v) => void gymActions.updateSettings({ defaultRestSec: v })}
            />
          }
        />
        <SettingsRow
          label="Ağırlık Birimi"
          control={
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
          }
        />
        <SettingsRow
          label="Bar Ağırlığı"
          control={
            <NumberInput
              value={s.barWeightKg ?? 20}
              min={0}
              max={45}
              step={2.5}
              suffix={s.weightUnit}
              onChange={(v) => void gymActions.updateSettings({ barWeightKg: v })}
            />
          }
        />
        <Switch
          label="Dinlenme Bitiş Sesi"
          checked={s.restSound !== false}
          onChange={(checked) => void gymActions.updateSettings({ restSound: checked })}
        />
        {isMobile && (
          <Switch
            label="Dinlenme Bitiş Titreşimi"
            checked={s.restVibrate !== false}
            onChange={(checked) => void gymActions.updateSettings({ restVibrate: checked })}
          />
        )}
      </SettingsList>

      <SettingsList>
        <SettingsRow
          label="Egzersiz Kataloğu"
          description={
            catalogueStatus.count > 0
              ? `${catalogueStatus.count.toLocaleString("tr-TR")} egzersiz önbellekte`
              : "Henüz yüklenmedi"
          }
          control={
            <Button
              variant="secondary"
              size="sm"
              loading={refreshingCatalogue}
              leftIcon={<RefreshCw size={13} strokeWidth={1.8} />}
              onClick={() => void handleRefreshCatalogue()}
            >
              Yenile
            </Button>
          }
        />
      </SettingsList>
    </div>
  );
}
