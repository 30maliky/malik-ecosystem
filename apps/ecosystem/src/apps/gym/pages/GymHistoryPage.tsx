import { useMemo, useState } from "react";
import {
  Activity,
  Clock,
  Dumbbell,
  Play,
  Plus,
  Scale,
  Settings,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  SegmentedControl,
  Tabs,
  Tooltip,
  useConfirm,
  useToast
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { findExerciseInCatalogue } from "../catalogue";
import { gymActions, useGymStore } from "../store";
import { labelEquipment, labelTarget, type GymBodyEntry, type GymWorkoutLog } from "../types";
import {
  buildExerciseBestMap,
  estimateOneRepMax,
  formatDurationClock,
  formatVolume
} from "../workoutStats";
import "../gym.css";

function capitalizeFirst(str: string): string {
  if (!str) return "";
  return str.charAt(0).toLocaleUpperCase("tr-TR") + str.slice(1);
}

function formatFullDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function formatShortDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "short"
  });
}

function todayDateInput(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function BodyWeightChart({
  entries,
  unit
}: {
  entries: GymBodyEntry[];
  unit: "kg" | "lb";
}) {
  // Chronological oldest -> newest
  const points = useMemo(() => [...entries].reverse().slice(-24), [entries]);
  if (points.length < 2) return null;

  const weights = points.map((p) => p.weightKg);
  const minW = Math.min(...weights);
  const maxW = Math.max(...weights);
  const pad = Math.max(0.5, (maxW - minW) * 0.2);
  const yMin = minW - pad;
  const yMax = maxW + pad;
  const span = Math.max(0.1, yMax - yMin);

  const W = 560;
  const H = 148;
  const padX = 16;
  const padY = 16;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;

  const coords = points.map((p, idx) => {
    const x = padX + (idx / Math.max(1, points.length - 1)) * innerW;
    const y = padY + (1 - (p.weightKg - yMin) / span) * innerH;
    return { x, y, entry: p };
  });

  const lineD = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(" ");
  const areaD = `${lineD} L ${(coords[coords.length - 1]?.x ?? W).toFixed(1)} ${(H - padY).toFixed(1)} L ${padX} ${(H - padY).toFixed(1)} Z`;

  return (
    <div className="gym-weight-chart-wrap">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="gym-weight-chart"
        role="img"
        aria-label="Vücut ağırlığı değişim grafiği"
      >
        <defs>
          <linearGradient id="gymWeightArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaD} fill="url(#gymWeightArea)" />
        <path
          d={lineD}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {coords.map((c) => (
          <circle
            key={c.entry.id}
            cx={c.x}
            cy={c.y}
            r="3.4"
            fill="var(--surface)"
            stroke="var(--accent)"
            strokeWidth="2"
          >
            <title>{`${c.entry.date}: ${c.entry.weightKg} ${unit}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}

export function GymHistoryPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { data } = useGymStore();
  const confirm = useConfirm();
  const { toast } = useToast();

  const unit = data.settings.weightUnit;
  const [activeTab, setActiveTab] = useState("workouts");

  // Detail modal
  const [selectedWorkout, setSelectedWorkout] = useState<GymWorkoutLog | null>(null);

  // Body weight modal
  const [weightModalOpen, setWeightModalOpen] = useState(false);
  const [weightDate, setWeightDate] = useState(todayDateInput);
  const [weightVal, setWeightVal] = useState("");
  const [weightNote, setWeightNote] = useState("");

  // Settings modal
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [setGoal, setSetGoal] = useState(String(data.settings.weeklyGoal));
  const [setRest, setSetRest] = useState(String(data.settings.defaultRestSec));
  const [setUnit, setSetUnit] = useState<"kg" | "lb">(data.settings.weightUnit);
  const [setMediaUrl, setSetMediaUrl] = useState(data.settings.mediaBaseUrl);

  const prRecords = useMemo(() => {
    const map = buildExerciseBestMap(data.workouts);
    return Array.from(map.entries())
      .map(([exerciseId, best]) => ({
        exerciseId,
        exercise: findExerciseInCatalogue(exerciseId, data.customExercises),
        ...best
      }))
      .sort((a, b) => b.best1RM - a.best1RM);
  }, [data.workouts, data.customExercises]);

  const weightSummary = useMemo(() => {
    const latest = data.bodyEntries[0];
    const prev = data.bodyEntries[1];
    if (!latest) return null;
    const delta = prev ? Math.round((latest.weightKg - prev.weightKg) * 10) / 10 : 0;
    const min = Math.min(...data.bodyEntries.map((b) => b.weightKg));
    const max = Math.max(...data.bodyEntries.map((b) => b.weightKg));
    return { latest, delta, min, max };
  }, [data.bodyEntries]);

  function openWeightModal() {
    setWeightDate(todayDateInput());
    setWeightVal(data.bodyEntries[0] ? String(data.bodyEntries[0].weightKg) : "");
    setWeightNote("");
    setWeightModalOpen(true);
  }

  function openSettingsModal() {
    setSetGoal(String(data.settings.weeklyGoal));
    setSetRest(String(data.settings.defaultRestSec));
    setSetUnit(data.settings.weightUnit);
    setSetMediaUrl(data.settings.mediaBaseUrl);
    setSettingsOpen(true);
  }

  async function handleSaveWeight() {
    const parsed = Number(weightVal.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed < 20 || parsed > 400) {
      toast({ variant: "warning", title: "Geçerli bir kilo değeri gir (örn. 76.5)" });
      return;
    }
    const entry: GymBodyEntry = {
      id: `body-${Date.now()}`,
      date: weightDate || todayDateInput(),
      weightKg: Math.round(parsed * 10) / 10,
      note: weightNote.trim() || undefined
    };
    await gymActions.addBodyEntry(entry);
    setWeightModalOpen(false);
    setActiveTab("body");
    toast({
      variant: "success",
      title: "Kilo kaydı eklendi",
      description: `${entry.weightKg} ${unit} (${entry.date})`
    });
  }

  async function handleDeleteBodyEntry(entry: GymBodyEntry) {
    const ok = await confirm({
      title: "Kilo Kaydını Sil",
      description: `${entry.date} tarihli ${entry.weightKg} ${unit} kaydı silinsin mi?`,
      confirmLabel: "Sil",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    await gymActions.deleteBodyEntry(entry.id);
    toast({ variant: "info", title: "Kilo kaydı silindi" });
  }

  async function handleDeleteWorkout(w: GymWorkoutLog) {
    const ok = await confirm({
      title: "Antrenman Kaydını Sil",
      description: `"${w.name}" (${formatShortDate(w.finishedAt)}) geçmişten kalıcı olarak silinsin mi?`,
      confirmLabel: "Sil",
      cancelLabel: "Vazgeç",
      danger: true
    });
    if (!ok) return;
    await gymActions.deleteWorkout(w.id);
    if (selectedWorkout?.id === w.id) setSelectedWorkout(null);
    toast({ variant: "info", title: "Antrenman silindi" });
  }

  async function handleSaveSettings() {
    await gymActions.updateSettings({
      weeklyGoal: Math.max(1, Math.min(7, Math.round(Number(setGoal) || 4))),
      defaultRestSec: Math.max(15, Math.min(600, Math.round(Number(setRest) || 90))),
      weightUnit: setUnit,
      mediaBaseUrl: setMediaUrl.trim()
    });
    setSettingsOpen(false);
    toast({ variant: "success", title: "Spor ayarları kaydedildi" });
  }

  return (
    <div className="gym-page">
      <Card
        variant="header"
        kicker="SPOR STÜDYOSU · TAKİP"
        title="Geçmiş & Vücut"
        description="Tamamlanan antrenmanlarını, 1RM kişisel rekorlarını ve vücut ağırlığı gidişatını incele."
        actions={
          <div className="gym-tags-row">
            <Button
              variant="secondary"
              size="md"
              leftIcon={<Settings size={14} />}
              onClick={openSettingsModal}
            >
              Ayarlar
            </Button>
            <Button
              variant="primary"
              size="md"
              leftIcon={<Plus size={14} strokeWidth={2} />}
              onClick={openWeightModal}
            >
              Kilo Kaydet
            </Button>
          </div>
        }
      />

      {/* Frameless Tabs */}
      <Tabs
        value={activeTab}
        onChange={setActiveTab}
        items={[
          { id: "workouts", label: "Antrenmanlar", badge: data.workouts.length },
          { id: "prs", label: "Kişisel Rekorlar", badge: prRecords.length },
          { id: "body", label: "Vücut Ağırlığı", badge: data.bodyEntries.length }
        ]}
      />

      {/* TAB 1: Workouts */}
      {activeTab === "workouts" && (
        <>
          {data.workouts.length === 0 ? (
            <EmptyState
              icon={<Activity size={28} strokeWidth={1.6} />}
              title="Henüz tamamlanmış antrenman yok"
              description="İlk canlı antrenmanını bitirdiğinde tüm setler, toplam hacim ve PR kayıtların burada listelenir."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Play size={13} />}
                  onClick={() => ctx.navigate("workout")}
                >
                  Antrenman Başlat
                </Button>
              }
            />
          ) : (
            <div className="gym-history-list">
              {data.workouts.map((w) => (
                <article key={w.id} className="gym-history-card">
                  <button
                    type="button"
                    className="gym-history-card-main"
                    onClick={() => setSelectedWorkout(w)}
                  >
                    <div className="gym-history-card-head">
                      <div className="gym-routine-card-title-wrap">
                        <h3 className="gym-routine-card-title">{w.name}</h3>
                        {w.prCount > 0 && (
                          <span className="gym-pr-pill">
                            <Trophy size={11} /> {w.prCount} PR
                          </span>
                        )}
                      </div>
                      <span className="gym-history-date">{formatFullDate(w.finishedAt)}</span>
                    </div>

                    <div className="gym-routine-meta">
                      <span className="gym-routine-meta-ico">
                        <Clock size={12} /> {formatDurationClock(w.durationSec)}
                      </span>
                      <span>·</span>
                      <span>{w.exercises.length} hareket</span>
                      <span>·</span>
                      <span>{w.totalSets} set</span>
                      <span>·</span>
                      <span className="gym-history-vol">{formatVolume(w.totalVolume, unit)}</span>
                    </div>

                    {w.note && <p className="gym-routine-desc">{w.note}</p>}
                  </button>

                  <div className="gym-history-card-side">
                    <Tooltip content="Kaydı sil" placement="top">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleDeleteWorkout(w)}
                        aria-label="Antrenman kaydını sil"
                      >
                        <Trash2 size={14} />
                      </Button>
                    </Tooltip>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* TAB 2: PRs */}
      {activeTab === "prs" && (
        <>
          {prRecords.length === 0 ? (
            <EmptyState
              icon={<Trophy size={28} strokeWidth={1.6} />}
              title="Henüz PR kaydı yok"
              description="Ağırlıklı çalışma setlerini tamamladıkça her hareketin tahmini 1RM rekoru otomatik hesaplanır."
            />
          ) : (
            <div className="gym-pr-grid">
              {prRecords.map((rec) => (
                <div key={rec.exerciseId} className="gym-pr-card">
                  <div className="gym-pr-card-top">
                    <span className="gym-pr-card-name">
                      {rec.exercise ? capitalizeFirst(rec.exercise.n) : rec.exerciseId}
                    </span>
                    <span className="gym-pr-1rm">
                      {rec.best1RM} {unit}
                    </span>
                  </div>
                  <div className="gym-pr-card-sub">
                    <span>
                      En iyi set: {rec.bestWeight} {unit} × {rec.bestReps}
                    </span>
                    <span>·</span>
                    <span>{formatShortDate(rec.lastDate)}</span>
                  </div>
                  {rec.exercise && (
                    <div className="gym-ex-card-tags">
                      <span className="gym-ex-tag is-target">{labelTarget(rec.exercise.tg)}</span>
                      <span className="gym-ex-tag">{labelEquipment(rec.exercise.eq)}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* TAB 3: Body Weight */}
      {activeTab === "body" && (
        <>
          {data.bodyEntries.length === 0 ? (
            <EmptyState
              icon={<Scale size={28} strokeWidth={1.6} />}
              title="Henüz kilo kaydı yok"
              description="Düzenli kilo girişi yaptığında değişim grafiği ve haftalık trend otomatik oluşur."
              action={
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Plus size={14} />}
                  onClick={openWeightModal}
                >
                  İlk Kiloyu Kaydet
                </Button>
              }
            />
          ) : (
            <div className="gym-body-stack">
              {weightSummary && (
                <section className="gym-panel">
                  <div className="gym-panel-head">
                    <div>
                      <h2 className="gym-panel-title">
                        Güncel: {weightSummary.latest.weightKg} {unit}
                      </h2>
                      <p className="gym-panel-desc">
                        En düşük {weightSummary.min} {unit} · En yüksek {weightSummary.max} {unit}
                      </p>
                    </div>
                    {weightSummary.delta !== 0 && (
                      <Badge variant={weightSummary.delta < 0 ? "success" : "accent"}>
                        <span className="gym-delta-inline">
                          {weightSummary.delta < 0 ? (
                            <TrendingDown size={12} />
                          ) : (
                            <TrendingUp size={12} />
                          )}
                          {weightSummary.delta > 0 ? "+" : ""}
                          {weightSummary.delta} {unit}
                        </span>
                      </Badge>
                    )}
                  </div>
                  {data.bodyEntries.length >= 2 && (
                    <div className="gym-panel-body">
                      <BodyWeightChart entries={data.bodyEntries} unit={unit} />
                    </div>
                  )}
                </section>
              )}

              <section className="gym-panel">
                <div className="gym-recent-list">
                  {data.bodyEntries.map((entry) => (
                    <div key={entry.id} className="gym-body-row">
                      <div className="gym-body-row-left">
                        <span className="gym-body-weight">
                          {entry.weightKg} {unit}
                        </span>
                        <span className="gym-body-date">{entry.date}</span>
                        {entry.note && <span className="gym-body-note">· {entry.note}</span>}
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
          )}
        </>
      )}

      {/* Workout Detail Modal */}
      <Modal
        open={Boolean(selectedWorkout)}
        onClose={() => setSelectedWorkout(null)}
        title={selectedWorkout?.name ?? ""}
        maxWidth={560}
        footer={
          selectedWorkout && (
            <div className="gym-modal-footer">
              <Button
                variant="danger"
                size="sm"
                leftIcon={<Trash2 size={13} />}
                onClick={() => void handleDeleteWorkout(selectedWorkout)}
              >
                Kaydı Sil
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setSelectedWorkout(null)}>
                Kapat
              </Button>
            </div>
          )
        }
      >
        {selectedWorkout && (
          <div className="gym-ex-detail">
            <div className="gym-ex-meta-grid">
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Tarih</span>
                <span className="gym-ex-meta-val">{formatFullDate(selectedWorkout.finishedAt)}</span>
              </div>
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Süre</span>
                <span className="gym-ex-meta-val">
                  {formatDurationClock(selectedWorkout.durationSec)}
                </span>
              </div>
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Toplam Hacim</span>
                <span className="gym-ex-meta-val is-accent">
                  {formatVolume(selectedWorkout.totalVolume, unit)}
                </span>
              </div>
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Set / PR</span>
                <span className="gym-ex-meta-val">
                  {selectedWorkout.totalSets} set
                  {selectedWorkout.prCount > 0 ? ` · ${selectedWorkout.prCount} PR` : ""}
                </span>
              </div>
            </div>

            {selectedWorkout.note && (
              <div className="gym-workout-note-box">{selectedWorkout.note}</div>
            )}

            <div className="gym-detail-ex-list">
              {selectedWorkout.exercises.map((wex, idx) => {
                const ex = findExerciseInCatalogue(wex.exerciseId, data.customExercises);
                return (
                  <div key={wex.id} className="gym-detail-ex-block">
                    <div className="gym-detail-ex-title">
                      <span className="gym-routine-ex-idx">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <Dumbbell size={13} className="gym-rest-ico-muted" />
                      <span>{ex ? capitalizeFirst(ex.n) : wex.exerciseId}</span>
                    </div>
                    <div className="gym-detail-sets">
                      {wex.sets.map((s, sIdx) => {
                        const orm = estimateOneRepMax(s.weight, s.reps);
                        return (
                          <div key={s.id} className="gym-detail-set-line">
                            <span className="gym-detail-set-idx">
                              {s.kind === "warmup" ? "I" : s.kind === "drop" ? "D" : `#${sIdx + 1}`}
                            </span>
                            <span className="gym-detail-set-val">
                              {s.weight} {unit} × {s.reps}
                            </span>
                            <span className="gym-detail-set-orm">
                              {orm > 0 ? `1RM ~${orm}` : ""}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Modal>

      {/* Log Body Weight Modal */}
      <Modal
        open={weightModalOpen}
        onClose={() => setWeightModalOpen(false)}
        title="Vücut Ağırlığı Kaydet"
        maxWidth={420}
        footer={
          <div className="gym-modal-footer">
            <Button variant="secondary" size="sm" onClick={() => setWeightModalOpen(false)}>
              Vazgeç
            </Button>
            <Button variant="primary" size="sm" onClick={() => void handleSaveWeight()}>
              Kaydet
            </Button>
          </div>
        }
      >
        <div className="gym-form-stack">
          <div className="gym-field-row">
            <label className="gym-field">
              <span className="gym-field-lbl">Tarih</span>
              <Input
                type="date"
                value={weightDate}
                onChange={(e) => setWeightDate(e.target.value)}
              />
            </label>
            <label className="gym-field">
              <span className="gym-field-lbl">Ağırlık ({unit}) *</span>
              <Input
                type="number"
                inputMode="decimal"
                step="0.1"
                placeholder="76.5"
                value={weightVal}
                onChange={(e) => setWeightVal(e.target.value)}
              />
            </label>
          </div>
          <label className="gym-field">
            <span className="gym-field-lbl">Not (Opsiyonel)</span>
            <Input
              placeholder="Örn: Sabah aç karnına"
              value={weightNote}
              onChange={(e) => setWeightNote(e.target.value)}
            />
          </label>
        </div>
      </Modal>

      {/* Gym Settings Modal */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Spor Stüdyosu Ayarları"
        maxWidth={460}
        footer={
          <div className="gym-modal-footer">
            <Button variant="secondary" size="sm" onClick={() => setSettingsOpen(false)}>
              Vazgeç
            </Button>
            <Button variant="primary" size="sm" onClick={() => void handleSaveSettings()}>
              Ayarları Kaydet
            </Button>
          </div>
        }
      >
        <div className="gym-form-stack">
          <div className="gym-field-row">
            <label className="gym-field">
              <span className="gym-field-lbl">Haftalık Hedef (Gün)</span>
              <Input
                type="number"
                min={1}
                max={7}
                value={setGoal}
                onChange={(e) => setSetGoal(e.target.value)}
              />
            </label>
            <label className="gym-field">
              <span className="gym-field-lbl">Varsayılan Dinlenme (sn)</span>
              <Input
                type="number"
                min={15}
                max={600}
                step={15}
                value={setRest}
                onChange={(e) => setSetRest(e.target.value)}
              />
            </label>
          </div>

          <div className="gym-field">
            <span className="gym-field-lbl">Ağırlık Birimi</span>
            <SegmentedControl
              value={setUnit}
              onChange={(val) => setSetUnit(val === "lb" ? "lb" : "kg")}
              options={[
                { value: "kg", label: "Kilogram (kg)" },
                { value: "lb", label: "Pound (lb)" }
              ]}
            />
          </div>

          <label className="gym-field">
            <span className="gym-field-lbl">Mobil Video Sunucu URL (Opsiyonel)</span>
            <Input
              placeholder="Örn: https://media.example.com/gym"
              value={setMediaUrl}
              onChange={(e) => setSetMediaUrl(e.target.value)}
            />
          </label>
        </div>
      </Modal>
    </div>
  );
}
