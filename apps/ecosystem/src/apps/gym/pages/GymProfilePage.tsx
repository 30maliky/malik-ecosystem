import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Camera,
  Plus,
  Scale,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp
} from "lucide-react";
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
  Select,
  Tabs,
  useConfirm,
  useToast
} from "@malik/ui";
import { PlateCalculatorContent } from "../components/PlateCalculatorModal";
import { analyzeBodyMetrics } from "../gymAnalytics";
import { gymActions, useGymStore } from "../store";
import type { GymBodyEntry, GymProgressPhoto } from "../types";
import "../gym.css";

function todayDateInput(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

async function compressImageFile(file: File, maxDim = 960, quality = 0.78): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Dosya okunamadı"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Görsel yüklenemedi"));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas desteklenmiyor"));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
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

const GUIDE_ITEMS = [
  {
    term: "Hareket Değiştir (Swap)",
    short: "Salonda makine/bench doluyken alternatifle anında değişim",
    detail:
      "Canlı antrenmandayken yapmak istediğin bench, kablo veya makine doluysa 'Değiştir' butonuna bas. Sistem otomatik olarak yalnızca aynı hedef kası çalıştıran alternatif hareketleri listeler; seçtiğinde set sayın ve düzenin bozulmadan hareket anında değişir."
  },
  {
    term: "Süperset",
    short: "İki hareketi dinlenmeden dönüşümlü yapmak",
    detail:
      "Örneğin Biceps Curl ile Triceps Pushdown'ı birbirine bağladığında (link ikonu) her iki hareket 'Süperset A' olarak işaretlenir. Birinin setini bitirip hemen diğerine geçerek antrenman süreni ciddi ölçüde kısaltabilirsin."
  },
  {
    term: "Tahmini 1RM (One-Rep Max)",
    short: "Tek tekrarda kaldırabileceğin maksimum teorik ağırlık",
    detail:
      "Epley formülüyle (Ağırlık × (1 + Tekrar/30)) hesaplanır. Örn: 80 kg × 8 tekrar ≈ 101.3 kg 1RM. Farklı tekrar sayılarındaki setlerini (ör. geçen hafta 75×10, bu hafta 80×8) adil biçimde kıyaslamanı sağlar."
  },
  {
    term: "PR (Personal Record / Kişisel Rekor)",
    short: "Bir harekette ulaştığın en yüksek güç seviyesi",
    detail:
      "Canlı antrenmanda bir çalışma setini ✓ ile işaretlediğinde, tahmini 1RM değerin geçmişteki tüm kayıtlarını geçerse sistem o sete anında turuncu PR rozeti koyar."
  },
  {
    term: "Yapısal Denge (Structural Balance)",
    short: "İtiş/Çekiş ve Ön/Arka bacak set dengesi",
    detail:
      "Sadece göğüs (itiş) çalışıp sırtı (çekiş) ihmal etmek omuz öne düşüklüğü ve sakatlık riski doğurur. İstatistikler → Yapısal Denge, son 28 günlük İtiş/Çekiş ve Ön Bacak/Arka Zincir oranını takip ederek dengesizlik oluştuğunda seni uyarır."
  },
  {
    term: "Hipertrofi Set Aralığı (MEV – MRV)",
    short: "Kas başına haftalık ideal çalışma seti sayısı",
    detail:
      "Bilimsel kas gelişimi araştırmalarına göre çoğu büyük kas grubu haftada 10–20 etkili çalışma seti aralığında en iyi büyür. Birincil kas 1.0 set, yardımcı kas 0.4 set olarak sayılır (ör. 3 set Bench Press = 3 Göğüs + 1.2 Triceps)."
  },
  {
    term: "Isınma (I) ve Drop Set (D)",
    short: "Set numarasına dokunarak set türünü değiştirme",
    detail:
      "Isınma setleri (I) eklemlerini hazırlar ama hacim/PR ve haftalık kas seti hesabına katılmaz. Drop set (D) ise tükenişten hemen sonra ağırlığı düşürüp devam ettiğin yoğunluk tekniğidir."
  },
  {
    term: "7 Günlük Trend & 21 Günlük Hız",
    short: "Su ve tuz dalgalanmalarından arındırılmış gerçek kilo gidişatı",
    detail:
      "Günlük tartılar tuz, karbonhidrat ve su tutulumu yüzünden bir günde ±1 kg oynayabilir. 7 günlük hareketli ortalama ve 21 günlük doğrusal regresyon hızı (kg/hafta), gerçekten yağ yakıp yakmadığını veya kas kazanıp kazanmadığını net gösterir."
  }
];

export function GymProfilePage() {
  const { data } = useGymStore();
  const confirm = useConfirm();
  const { toast } = useToast();

  const unit = data.settings.weightUnit;
  const silhouette = data.settings.bodySilhouette ?? "male";

  const [activeTab, setActiveTab] = useState("body");
  const [bodyChartMetric, setBodyChartMetric] = useState<"weight" | "fat" | "waist" | "arm">("weight");

  // Body measurement modal
  const [weightModalOpen, setWeightModalOpen] = useState(false);
  const [mDate, setMDate] = useState(todayDateInput);
  const [mWeight, setMWeight] = useState("");
  const [mFat, setMFat] = useState("");
  const [mWaist, setMWaist] = useState("");
  const [mChest, setMChest] = useState("");
  const [mArm, setMArm] = useState("");
  const [mThigh, setMThigh] = useState("");
  const [mNote, setMNote] = useState("");

  // Progress photos state (stored separately in gym/photos)
  const [photos, setPhotos] = useState<GymProgressPhoto[]>([]);
  const [photosLoaded, setPhotosLoaded] = useState(false);
  const [beforePhotoId, setBeforePhotoId] = useState("");
  const [afterPhotoId, setAfterPhotoId] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void gymActions.loadPhotos().then((list) => {
      const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date));
      setPhotos(sorted);
      setPhotosLoaded(true);
      if (sorted.length >= 2) {
        setBeforePhotoId(sorted[sorted.length - 1]?.id ?? "");
        setAfterPhotoId(sorted[0]?.id ?? "");
      }
    });
  }, []);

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
    setActiveTab("body");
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

  async function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const dataUrl = await compressImageFile(file);
      const item: GymProgressPhoto = {
        id: `pho-${Date.now()}`,
        date: todayDateInput(),
        dataUrl,
        weightKg: bodyAnalysis.latest?.weightKg
      };
      const next = [item, ...photos].sort((a, b) => b.date.localeCompare(a.date));
      setPhotos(next);
      await gymActions.savePhotos(next);
      if (next.length >= 2) {
        setAfterPhotoId(item.id);
        if (!beforePhotoId) setBeforePhotoId(next[next.length - 1]?.id ?? "");
      }
      toast({ variant: "success", title: "Gelişim fotoğrafı eklendi" });
    } catch {
      toast({ variant: "danger", title: "Fotoğraf işlenemedi" });
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleDeletePhoto(photo: GymProgressPhoto) {
    const ok = await confirm({
      title: "Fotoğrafı Sil",
      description: `${photo.date} tarihli gelişim fotoğrafı kalıcı olarak silinsin mi?`,
      confirmLabel: "Sil",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    const next = photos.filter((p) => p.id !== photo.id);
    setPhotos(next);
    await gymActions.savePhotos(next);
    toast({ variant: "info", title: "Fotoğraf silindi" });
  }

  const photoOptions = photos.map((p) => ({
    value: p.id,
    label: `${p.date}${p.weightKg ? ` (${p.weightKg} ${unit})` : ""}`
  }));
  const beforePhoto = photos.find((p) => p.id === beforePhotoId) ?? photos[photos.length - 1];
  const afterPhoto = photos.find((p) => p.id === afterPhotoId) ?? photos[0];

  return (
    <div className="gym-page">
      <Card
        variant="header"
        kicker="SPOR STÜDYOSU · KİŞİSEL PROFİL"
        title="Profil & Vücut"
        description="Vücut kompozisyonu, hedef kilo, öncesi/sonrası fotoğrafları, plaka hesaplayıcı ve spor terimleri kılavuzu."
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

      <Tabs
        value={activeTab}
        onChange={setActiveTab}
        items={[
          { id: "body", label: "Vücut & Ölçümler", badge: data.bodyEntries.length },
          { id: "photos", label: "Gelişim Fotoğrafları", badge: photos.length },
          { id: "tools", label: "Plaka & 1RM" },
          { id: "guide", label: "Spor Kılavuzu" }
        ]}
      />

      {/* ===== TAB 1: BODY COMPOSITION & INTERACTIVE PROFILE ===== */}
      {activeTab === "body" && (
        <div className="gym-body-stack">
          {/* Interactive Profile Strip (Height, Target Weight, Silhouette) */}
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
              description="Kilo, yağ oranı ve çevre ölçümlerini kaydettiğinde 7 günlük trend, haftalık hız, BKİ ve yağsız kütle otomatik hesaplanır."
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
      )}

      {/* ===== TAB 2: PROGRESS PHOTOS (BEFORE / AFTER) ===== */}
      {activeTab === "photos" && (
        <div className="gym-body-stack">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={(e) => void handlePhotoSelected(e)}
          />

          <div className="gym-results-meta">
            <span>FOTOĞRAFLAR YALNIZCA KENDİ HESABINDA SAKLANIR</span>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Camera size={14} />}
              disabled={uploadingPhoto}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploadingPhoto ? "Yükleniyor..." : "Fotoğraf Ekle"}
            </Button>
          </div>

          {photosLoaded && photos.length === 0 ? (
            <EmptyState
              icon={<Camera size={28} strokeWidth={1.6} />}
              title="Henüz gelişim fotoğrafı yok"
              description="Aylık veya haftalık fotoğraf ekleyerek Öncesi / Sonrası yan yana karşılaştırma yapabilirsin."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Camera size={14} />}
                  onClick={() => fileInputRef.current?.click()}
                >
                  İlk Fotoğrafı Ekle
                </Button>
              }
            />
          ) : (
            <>
              {photos.length >= 2 && beforePhoto && afterPhoto && (
                <section className="gym-panel">
                  <div className="gym-panel-head">
                    <div>
                      <h2 className="gym-panel-title">Öncesi / Sonrası Karşılaştırma</h2>
                      <p className="gym-panel-desc">İki tarihi seçip değişimini yan yana incele</p>
                    </div>
                  </div>
                  <div className="gym-panel-body gym-compare-grid">
                    <div className="gym-compare-col">
                      <Select
                        value={beforePhoto.id}
                        options={photoOptions}
                        backdrop
                        onChange={setBeforePhotoId}
                      />
                      <img src={beforePhoto.dataUrl} alt="Öncesi" className="gym-compare-img" />
                    </div>
                    <div className="gym-compare-col">
                      <Select
                        value={afterPhoto.id}
                        options={photoOptions}
                        backdrop
                        onChange={setAfterPhotoId}
                      />
                      <img src={afterPhoto.dataUrl} alt="Sonrası" className="gym-compare-img" />
                    </div>
                  </div>
                </section>
              )}

              <div className="gym-photo-grid">
                {photos.map((p) => (
                  <div key={p.id} className="gym-photo-card">
                    <img src={p.dataUrl} alt={p.date} className="gym-photo-thumb" />
                    <div className="gym-photo-foot">
                      <div>
                        <div className="gym-photo-date">{p.date}</div>
                        {p.weightKg && (
                          <div className="gym-photo-weight">
                            {p.weightKg} {unit}
                          </div>
                        )}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleDeletePhoto(p)}
                        aria-label="Fotoğrafı sil"
                      >
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ===== TAB 3: PLATE & 1RM CALCULATOR ===== */}
      {activeTab === "tools" && (
        <section className="gym-panel">
          <div className="gym-panel-head">
            <div>
              <h2 className="gym-panel-title">Plaka & 1RM Hesaplayıcı</h2>
              <p className="gym-panel-desc">
                Halterin her iki tarafına takılacak plakaları ve 1RM yüzdelerini hesapla
              </p>
            </div>
          </div>
          <div className="gym-panel-body">
            <PlateCalculatorContent
              initialWeight={60}
              barWeight={data.settings.barWeightKg ?? 20}
              unit={unit}
            />
          </div>
        </section>
      )}

      {/* ===== TAB 4: SPORTS GLOSSARY / GUIDE ===== */}
      {activeTab === "guide" && (
        <div className="gym-guide-grid">
          {GUIDE_ITEMS.map((item) => (
            <article key={item.term} className="gym-panel">
              <div className="gym-panel-head">
                <div>
                  <h3 className="gym-panel-title">{item.term}</h3>
                  <p className="gym-panel-desc">{item.short}</p>
                </div>
                <BookOpen size={15} className="gym-rest-ico-muted" />
              </div>
              <div className="gym-panel-body">
                <p className="gym-guide-text">{item.detail}</p>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Rich Body Composition Entry Modal */}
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
