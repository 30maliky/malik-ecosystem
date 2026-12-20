import { useMemo, useState } from "react";
import { Plus, Scale, Target, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  NumberInput,
  Progress,
  SegmentedControl,
  useConfirm,
  useToast
} from "@malik/ui";
import { analyzeBodyMetrics } from "../gymAnalytics";
import { gymActions, useGymStore } from "../store";
import type { GymBodyEntry } from "../types";
import "../gym.css";

function todayDateInput(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function BodyTrendChart({
  series,
  secondarySeries,
  unit
}: {
  series: { label: string; value: number }[];
  secondarySeries?: { label: string; value: number }[];
  unit: string;
}) {
  if (series.length < 2) return null;
  const allVals = [
    ...series.map((p) => p.value),
    ...(secondarySeries?.map((p) => p.value) ?? [])
  ];
  const minV = Math.min(...allVals);
  const maxV = Math.max(...allVals);
  const pad = Math.max(0.5, (maxV - minV) * 0.18);
  const yMin = minV - pad;
  const yMax = maxV + pad;
  const span = Math.max(0.1, yMax - yMin);

  const W = 580;
  const H = 166;
  const padX = 18;
  const padY = 18;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;

  const toCoords = (pts: { label: string; value: number }[]) =>
    pts.map((p, idx) => ({
      x: padX + (idx / Math.max(1, pts.length - 1)) * innerW,
      y: padY + (1 - (p.value - yMin) / span) * innerH,
      ...p
    }));

  const primary = toCoords(series);
  const secondary = secondarySeries ? toCoords(secondarySeries) : null;
  const pathOf = (coords: { x: number; y: number }[]) =>
    coords
      .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ");

  const mainLine = pathOf(primary);
  const areaLine = `${mainLine} L ${(primary[primary.length - 1]?.x ?? W).toFixed(1)} ${(H - padY).toFixed(1)} L ${padX} ${(H - padY).toFixed(1)} Z`;

  return (
    <div className="gym-weight-chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="gym-weight-chart" role="img" aria-label="Vücut değişim grafiği">
        <defs>
          <linearGradient id="gymBodyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1={padX} y1={padY} x2={W - padX} y2={padY} stroke="var(--border)" strokeDasharray="3 3" />
        <line x1={padX} y1={H / 2} x2={W - padX} y2={H / 2} stroke="var(--border)" strokeDasharray="3 3" />
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="var(--border)" />
        <path d={areaLine} fill="url(#gymBodyGrad)" />
        {secondary && (
          <path
            d={pathOf(secondary)}
            fill="none"
            stroke="var(--text-muted)"
            strokeOpacity="0.45"
            strokeWidth="1.4"
            strokeDasharray="3 3"
          />
        )}
        <path
          d={mainLine}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {primary.map((c, idx) => (
          <circle
            key={`${c.label}-${idx}`}
            cx={c.x}
            cy={c.y}
            r="3.2"
            fill="var(--surface)"
            stroke="var(--accent)"
            strokeWidth="2"
          >
            <title>{`${c.label}: ${c.value} ${unit}`}</title>
          </circle>
        ))}
      </svg>
      <div className="gym-chart-axis">
        <span>{series[0]?.label}</span>
        <span>
          Min {Math.round(minV * 10) / 10} {unit} · Maks {Math.round(maxV * 10) / 10} {unit}
        </span>
        <span>{series[series.length - 1]?.label}</span>
      </div>
    </div>
  );
}

export function GymProfilePage() {
  const { data } = useGymStore();
  const confirm = useConfirm();
  const { toast } = useToast();

  const unit = data.settings.weightUnit;
  const silhouette = data.settings.bodySilhouette ?? "male";
  const [bodyChartMetric, setBodyChartMetric] = useState<"weight" | "fat" | "waist" | "arm">("weight");

  const [weightModalOpen, setWeightModalOpen] = useState(false);
  const [mDate, setMDate] = useState(todayDateInput);
  const [mWeight, setMWeight] = useState("");
  const [mFat, setMFat] = useState("");
  const [mWaist, setMWaist] = useState("");
  const [mChest, setMChest] = useState("");
  const [mArm, setMArm] = useState("");
  const [mThigh, setMThigh] = useState("");
  const [mNote, setMNote] = useState("");

  const bodyAnalysis = useMemo(
    () =>
      analyzeBodyMetrics(
        data.bodyEntries,
        data.settings.heightCm,
        data.settings.targetWeightKg
      ),
    [data.bodyEntries, data.settings.heightCm, data.settings.targetWeightKg]
  );

  const bodyChartData = useMemo(() => {
    if (bodyChartMetric === "weight") {
      const pts = bodyAnalysis.trendPoints.slice(-30);
      return {
        primary: pts.map((p) => ({ label: p.date.slice(5), value: p.trend })),
        secondary: pts.map((p) => ({ label: p.date.slice(5), value: p.weight })),
        unit,
        emptyMsg: "Trend grafiği için en az 2 kilo kaydı gerekli."
      };
    }
    const sorted = [...data.bodyEntries].sort((a, b) => a.date.localeCompare(b.date));
    if (bodyChartMetric === "fat") {
      const pts = sorted.filter((e) => e.bodyFatPct && e.bodyFatPct > 0).slice(-30);
      return {
        primary: pts.map((p) => ({ label: p.date.slice(5), value: p.bodyFatPct ?? 0 })),
        unit: "%",
        emptyMsg: "Grafik için en az 2 yağ oranı (%) kaydı ekle."
      };
    }
    if (bodyChartMetric === "waist") {
      const pts = sorted.filter((e) => e.waistCm && e.waistCm > 0).slice(-30);
      return {
        primary: pts.map((p) => ({ label: p.date.slice(5), value: p.waistCm ?? 0 })),
        unit: "cm",
        emptyMsg: "Grafik için en az 2 bel çevresi (cm) kaydı ekle."
      };
    }
    const pts = sorted.filter((e) => e.armCm && e.armCm > 0).slice(-30);
    return {
      primary: pts.map((p) => ({ label: p.date.slice(5), value: p.armCm ?? 0 })),
      unit: "cm",
      emptyMsg: "Grafik için en az 2 kol çevresi (cm) kaydı ekle."
    };
  }, [bodyChartMetric, bodyAnalysis.trendPoints, data.bodyEntries, unit]);

  function openWeightModal() {
    const latest = data.bodyEntries[0];
    setMDate(todayDateInput());
    setMWeight(latest ? String(latest.weightKg) : "");
    setMFat(latest?.bodyFatPct ? String(latest.bodyFatPct) : "");
    setMWaist(latest?.waistCm ? String(latest.waistCm) : "");
    setMChest(latest?.chestCm ? String(latest.chestCm) : "");
    setMArm(latest?.armCm ? String(latest.armCm) : "");
    setMThigh(latest?.thighCm ? String(latest.thighCm) : "");
    setMNote("");
    setWeightModalOpen(true);
  }

  function parseOptNum(raw: string, min: number, max: number): number | undefined {
    const t = raw.trim().replace(",", ".");
    if (!t) return undefined;
    const n = Number(t);
    if (!Number.isFinite(n) || n < min || n > max) return undefined;
    return Math.round(n * 10) / 10;
  }

  async function handleSaveBodyEntry() {
    const w = parseOptNum(mWeight, 20, 400);
    if (!w) {
      toast({ variant: "warning", title: "Geçerli bir kilo değeri gir (örn. 76.5)" });
      return;
    }
    const entry: GymBodyEntry = {
      id: `body-${Date.now()}`,
      date: mDate || todayDateInput(),
      weightKg: w,
      bodyFatPct: parseOptNum(mFat, 2, 65),
      waistCm: parseOptNum(mWaist, 40, 200),
      chestCm: parseOptNum(mChest, 50, 200),
      armCm: parseOptNum(mArm, 15, 80),
      thighCm: parseOptNum(mThigh, 25, 120),
      note: mNote.trim() || undefined
    };
    await gymActions.addBodyEntry(entry);
    setWeightModalOpen(false);
    toast({
      variant: "success",
      title: "Vücut ölçümü kaydedildi",
      description: `${entry.weightKg} ${unit}${entry.bodyFatPct ? ` · %${entry.bodyFatPct} yağ` : ""}`
    });
  }

  async function handleDeleteBodyEntry(entry: GymBodyEntry) {
    const ok = await confirm({
      title: "Ölçüm Kaydını Sil",
      description: `${entry.date} tarihli ${entry.weightKg} ${unit} kaydı silinsin mi?`,
      confirmLabel: "Sil",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    await gymActions.deleteBodyEntry(entry.id);
    toast({ variant: "info", title: "Kayıt silindi" });
  }

  return (
    <div className="gym-page">
      <Card
        variant="header"
        kicker="SPOR STÜDYOSU · PROFİL"
        title="Profil & Vücut"
        description="Boy, hedef kilo, vücut ölçümleri, 7 günlük trend ve haftalık ortalamalar."
        actions={
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus size={14} strokeWidth={2} />}
            onClick={openWeightModal}
          >
            Ölçüm Kaydet
          </Button>
        }
      />

      <div className="gym-body-stack">
        {/* Interactive Profile Strip */}
        <section className="gym-panel">
          <div className="gym-panel-body gym-profile-strip">
            <div className="gym-profile-ctrl">
              <span className="gym-ex-meta-lbl">BOY</span>
              <NumberInput
                value={data.settings.heightCm ?? 178}
                min={120}
                max={230}
                step={1}
                suffix="cm"
                onChange={(v) => void gymActions.updateSettings({ heightCm: v })}
              />
            </div>
            <div className="gym-profile-ctrl">
              <span className="gym-ex-meta-lbl">HEDEF KİLO</span>
              <NumberInput
                value={data.settings.targetWeightKg ?? 75}
                min={35}
                max={200}
                step={0.5}
                suffix={unit}
                onChange={(v) => void gymActions.updateSettings({ targetWeightKg: v })}
              />
            </div>
            <div className="gym-profile-ctrl">
              <span className="gym-ex-meta-lbl">ANATOMİK SİLÜET</span>
              <SegmentedControl
                value={silhouette}
                onChange={(v) =>
                  void gymActions.updateSettings({
                    bodySilhouette: v === "female" ? "female" : "male"
                  })
                }
                options={[
                  { value: "male", label: "Erkek" },
                  { value: "female", label: "Kadın" }
                ]}
              />
            </div>
          </div>
        </section>

        {!bodyAnalysis.latest ? (
          <EmptyState
            icon={<Scale size={28} strokeWidth={1.6} />}
            title="Henüz vücut ölçümü yok"
            description="Kilo ve ölçümlerini kaydettiğinde 7 günlük trend, haftalık hız, BKİ ve yağsız kütle otomatik hesaplanır."
            action={
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus size={14} />}
                onClick={openWeightModal}
              >
                İlk Ölçümü Kaydet
              </Button>
            }
          />
        ) : (
          <>
            <div className="gym-kpi-grid">
              <div className="gym-kpi-card">
                <span className="gym-ex-meta-lbl">GÜNCEL KİLO</span>
                <span className="gym-kpi-val">
                  {bodyAnalysis.latest.weightKg} <small>{unit}</small>
                </span>
                <span className="gym-kpi-sub">
                  Min {bodyAnalysis.minWeight} · Maks {bodyAnalysis.maxWeight} {unit}
                </span>
              </div>
              <div className="gym-kpi-card">
                <span className="gym-ex-meta-lbl">HAFTALIK HIZ (21G)</span>
                <span className="gym-kpi-val">
                  {bodyAnalysis.weeklyRate !== null ? (
                    <span className="gym-delta-inline">
                      {bodyAnalysis.weeklyRate < 0 ? (
                        <TrendingDown size={16} className="gym-kpi-good" />
                      ) : bodyAnalysis.weeklyRate > 0 ? (
                        <TrendingUp size={16} className="gym-rest-ico" />
                      ) : null}
                      {bodyAnalysis.weeklyRate > 0 ? "+" : ""}
                      {bodyAnalysis.weeklyRate} <small>{unit}/hf</small>
                    </span>
                  ) : (
                    "—"
                  )}
                </span>
                <span className="gym-kpi-sub">
                  {bodyAnalysis.weeklyRatePct !== null
                    ? `Haftada %${bodyAnalysis.weeklyRatePct > 0 ? "+" : ""}${bodyAnalysis.weeklyRatePct}`
                    : "En az 3 tartı (5+ gün) gerekli"}
                </span>
              </div>
              <div className="gym-kpi-card">
                <span className="gym-ex-meta-lbl">BKİ (BMI)</span>
                <span className="gym-kpi-val">
                  {bodyAnalysis.bmi !== null ? bodyAnalysis.bmi : "—"}
                </span>
                <span className="gym-kpi-sub">
                  {bodyAnalysis.bmiCategory ?? "Boyunu yukarıdan gir"}
                </span>
              </div>
              <div className="gym-kpi-card">
                <span className="gym-ex-meta-lbl">YAĞSIZ KÜTLE (LBM)</span>
                <span className="gym-kpi-val">
                  {bodyAnalysis.leanMassKg !== null ? (
                    <>
                      {bodyAnalysis.leanMassKg} <small>{unit}</small>
                    </>
                  ) : (
                    "—"
                  )}
                </span>
                <span className="gym-kpi-sub">
                  {bodyAnalysis.fatMassKg !== null
                    ? `Yağ kütlesi: ${bodyAnalysis.fatMassKg} ${unit}`
                    : "Ölçüme yağ % ekle"}
                </span>
              </div>
            </div>

            {data.settings.targetWeightKg && data.settings.targetWeightKg > 20 && (
              <section className="gym-panel">
                <div className="gym-panel-body gym-target-goal-body">
                  <div className="gym-target-goal-head">
                    <span className="gym-target-goal-title">
                      <Target size={15} className="gym-rest-ico" />
                      Hedef Kilo: {data.settings.targetWeightKg} {unit}
                    </span>
                    <span className="gym-routine-meta">
                      Kalan:{" "}
                      {Math.abs(
                        Math.round(
                          (data.settings.targetWeightKg - bodyAnalysis.latest.weightKg) * 10
                        ) / 10
                      )}{" "}
                      {unit}
                      {bodyAnalysis.etaWeeks ? ` · Tahmini ~${bodyAnalysis.etaWeeks} hafta` : ""}
                    </span>
                  </div>
                  <Progress value={bodyAnalysis.targetProgressPct ?? 0} variant="accent" size="sm" />
                </div>
              </section>
            )}

            <section className="gym-panel">
              <div className="gym-panel-head">
                <div>
                  <h2 className="gym-panel-title">Vücut Değişim Grafiği</h2>
                  <p className="gym-panel-desc">
                    {bodyChartMetric === "weight"
                      ? "Turuncu çizgi 7 günlük hareketli ortalama, kesikli çizgi günlük tartılar"
                      : "Zaman içindeki vücut ölçümlerin"}
                  </p>
                </div>
                <SegmentedControl
                  value={bodyChartMetric}
                  onChange={(v) =>
                    setBodyChartMetric(v === "fat" || v === "waist" || v === "arm" ? v : "weight")
                  }
                  options={[
                    { value: "weight", label: "Kilo" },
                    { value: "fat", label: "Yağ %" },
                    { value: "waist", label: "Bel" },
                    { value: "arm", label: "Kol" }
                  ]}
                />
              </div>
              <div className="gym-panel-body">
                {bodyChartData.primary.length >= 2 ? (
                  <BodyTrendChart
                    series={bodyChartData.primary}
                    secondarySeries={bodyChartData.secondary}
                    unit={bodyChartData.unit}
                  />
                ) : (
                  <div className="gym-editor-empty">{bodyChartData.emptyMsg}</div>
                )}
              </div>
            </section>

            <div className="gym-dash-grid">
              <section className="gym-panel">
                <div className="gym-panel-head">
                  <div>
                    <h2 className="gym-panel-title">Haftalık Ortalamalar</h2>
                    <p className="gym-panel-desc">Günlük dalgalanmalardan arındırılmış</p>
                  </div>
                </div>
                <div className="gym-recent-list">
                  {bodyAnalysis.weeklyMeans.slice(0, 8).map((wk) => (
                    <div key={wk.weekStartIso} className="gym-body-row">
                      <div className="gym-body-row-left">
                        <span className="gym-body-weight">
                          {wk.avg} {unit}
                        </span>
                        <span className="gym-body-date">
                          {wk.label} ({wk.count} tartı)
                        </span>
                      </div>
                      {wk.delta !== null && wk.delta !== 0 && (
                        <Badge variant={wk.delta < 0 ? "success" : "accent"}>
                          {wk.delta > 0 ? "+" : ""}
                          {wk.delta} {unit}
                        </Badge>
                      )}
                    </div>
                  ))}
                </div>
              </section>

              <section className="gym-panel">
                <div className="gym-panel-head">
                  <div>
                    <h2 className="gym-panel-title">Tüm Ölçümler</h2>
                    <p className="gym-panel-desc">Kilo, yağ % ve çevre kayıtların</p>
                  </div>
                </div>
                <div className="gym-recent-list">
                  {data.bodyEntries.slice(0, 12).map((entry) => (
                    <div key={entry.id} className="gym-body-row">
                      <div className="gym-body-row-left">
                        <span className="gym-body-weight">
                          {entry.weightKg} {unit}
                        </span>
                        <span className="gym-body-date">{entry.date}</span>
                        {entry.bodyFatPct && (
                          <span className="gym-ex-tag">%{entry.bodyFatPct} yağ</span>
                        )}
                        {entry.waistCm && (
                          <span className="gym-ex-tag">Bel {entry.waistCm}cm</span>
                        )}
                        {entry.armCm && <span className="gym-ex-tag">Kol {entry.armCm}cm</span>}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleDeleteBodyEntry(entry)}
                        aria-label="Kilo kaydını sil"
                      >
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </>
        )}
      </div>

      {/* Body Composition Entry Modal */}
      <Modal
        open={weightModalOpen}
        onClose={() => setWeightModalOpen(false)}
        title="Vücut Ölçümü Kaydet"
        maxWidth={500}
        footer={
          <div className="gym-modal-footer">
            <Button variant="secondary" size="sm" onClick={() => setWeightModalOpen(false)}>
              Vazgeç
            </Button>
            <Button variant="primary" size="sm" onClick={() => void handleSaveBodyEntry()}>
              Kaydet
            </Button>
          </div>
        }
      >
        <div className="gym-form-stack">
          <div className="gym-field-row">
            <label className="gym-field">
              <span className="gym-field-lbl">Tarih</span>
              <Input type="date" value={mDate} onChange={(e) => setMDate(e.target.value)} />
            </label>
            <label className="gym-field">
              <span className="gym-field-lbl">Ağırlık ({unit}) *</span>
              <Input
                type="number"
                inputMode="decimal"
                step="0.1"
                placeholder="76.5"
                value={mWeight}
                onChange={(e) => setMWeight(e.target.value)}
              />
            </label>
          </div>
          <div className="gym-field-row">
            <label className="gym-field">
              <span className="gym-field-lbl">Yağ Oranı (%)</span>
              <Input
                type="number"
                inputMode="decimal"
                step="0.1"
                placeholder="15.0"
                value={mFat}
                onChange={(e) => setMFat(e.target.value)}
              />
            </label>
            <label className="gym-field">
              <span className="gym-field-lbl">Bel Çevresi (cm)</span>
              <Input
                type="number"
                inputMode="decimal"
                step="0.5"
                placeholder="82"
                value={mWaist}
                onChange={(e) => setMWaist(e.target.value)}
              />
            </label>
          </div>
          <div className="gym-field-row">
            <label className="gym-field">
              <span className="gym-field-lbl">Göğüs (cm)</span>
              <Input
                type="number"
                inputMode="decimal"
                step="0.5"
                placeholder="102"
                value={mChest}
                onChange={(e) => setMChest(e.target.value)}
              />
            </label>
            <label className="gym-field">
              <span className="gym-field-lbl">Kol / Biceps (cm)</span>
              <Input
                type="number"
                inputMode="decimal"
                step="0.5"
                placeholder="38"
                value={mArm}
                onChange={(e) => setMArm(e.target.value)}
              />
            </label>
          </div>
          <div className="gym-field-row">
            <label className="gym-field">
              <span className="gym-field-lbl">Bacak (cm)</span>
              <Input
                type="number"
                inputMode="decimal"
                step="0.5"
                placeholder="58"
                value={mThigh}
                onChange={(e) => setMThigh(e.target.value)}
              />
            </label>
            <label className="gym-field">
              <span className="gym-field-lbl">Not (Opsiyonel)</span>
              <Input
                placeholder="Sabah aç karnına"
                value={mNote}
                onChange={(e) => setMNote(e.target.value)}
              />
            </label>
          </div>
        </div>
      </Modal>
    </div>
  );
}
