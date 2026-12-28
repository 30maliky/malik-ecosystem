import { useState } from "react";
import { RefreshCw, RotateCcw } from "lucide-react";
import { Button, useConfirm, useToast } from "@malik/ui";
import { HubSharePanel } from "../../../components/hub/HubSharePanel";
import { mathActions, useMathStore } from "../store";

export function MathSettingsPage() {
  const { content, progress } = useMathStore();
  const confirm = useConfirm();
  const { toast } = useToast();
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    const ok = await mathActions.refreshContent();
    setRefreshing(false);
    toast({
      title: ok ? "MATH 101 soru bankası buluttan yenilendi" : "Bulut yenilemesi başarısız",
      variant: ok ? "success" : "danger"
    });
  };

  const handleReset = async () => {
    const accepted = await confirm({
      title: "MATH 101 ilerlemesini sıfırla?",
      description: `İşaretlediğin ${progress.solvedIds.length} çözüldü ve ${progress.flaggedIds.length} takıldım kaydı temizlenecek.`,
      confirmLabel: "Sıfırla",
      danger: true
    });
    if (!accepted) return;
    await mathActions.resetProgress();
    toast({ title: "MATH 101 ilerlemesi sıfırlandı", variant: "success" });
  };

  return (
    <div style={{ display: "grid", gap: "16px" }}>
      <HubSharePanel hubId="math101" hubTitle="MATH 101 — Çalışma Masası" />

      <div
        style={{
          border: "1px solid var(--border)",
          borderRadius: "10px",
          background: "var(--surface)",
          padding: "16px",
          display: "grid",
          gap: "12px"
        }}
      >
        <div style={{ fontWeight: 700, fontSize: "0.92rem" }}>Soru Bankası &amp; İlerleme</div>
        <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
          Toplam {content?.questions.length ?? 0} soru · {content?.sections.length ?? 0} bölüm ·{" "}
          {progress.solvedIds.length} çözüldü · {progress.flaggedIds.length} takıldım
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw size={14} strokeWidth={1.8} />}
            onClick={() => void handleRefresh()}
            disabled={refreshing}
          >
            {refreshing ? "Yenileniyor..." : "Buluttan Yenile"}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RotateCcw size={14} strokeWidth={1.8} />}
            onClick={() => void handleReset()}
          >
            İlerlemeyi Sıfırla
          </Button>
        </div>
      </div>
    </div>
  );
}
