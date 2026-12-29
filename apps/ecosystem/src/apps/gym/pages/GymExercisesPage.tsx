import { useDeferredValue, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Dumbbell, Search, Sparkles, X } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Modal,
  Select,
  useConfirm,
  useToast
} from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import {
  getCachedCatalogue,
  getExerciseStillUrl,
  getExerciseVideoUrl
} from "../catalogue";
import {
  BODY_MUSCLE_LABELS,
  BODY_MUSCLE_SLUGS,
  BODY_SLUG_TO_TARGETS,
  MuscleBodyMap,
  TARGET_TO_BODY_SLUG,
  type BodyMuscleSlug
} from "../components/MuscleBodyMap";
import { createSessionFromRoutine } from "../starterRoutines";
import { gymActions, useGymStore } from "../store";
import {
  BODY_PART_LABELS,
  CATEGORY_LABELS,
  EQUIPMENT_LABELS,
  labelBodyPart,
  labelCategory,
  labelEquipment,
  labelTarget,
  type GymExerciseRaw
} from "../types";
import "../gym.css";

const PAGE_STEP = 48;

function formatExerciseName(raw: string): string {
  if (!raw) return "";
  return raw.charAt(0).toLocaleUpperCase("tr-TR") + raw.slice(1);
}

function ExerciseThumb({
  exercise,
  mediaBaseUrl
}: {
  exercise: GymExerciseRaw;
  mediaBaseUrl: string;
}) {
  const [failed, setFailed] = useState(false);
  const stillUrl = getExerciseStillUrl(exercise.id, mediaBaseUrl);

  if (!stillUrl || failed) {
    return (
      <div className="gym-ex-thumb-fallback" aria-hidden="true">
        <Dumbbell size={20} strokeWidth={1.6} />
      </div>
    );
  }

  return (
    <img
      className="gym-ex-thumb"
      src={stillUrl}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

function ExerciseVideoStage({
  exercise,
  mediaBaseUrl
}: {
  exercise: GymExerciseRaw;
  mediaBaseUrl: string;
}) {
  const [failed, setFailed] = useState(false);
  const videoUrl = getExerciseVideoUrl(exercise.id, mediaBaseUrl);
  const stillUrl = getExerciseStillUrl(exercise.id, mediaBaseUrl);

  if (!videoUrl || failed) {
    return (
      <div className="gym-modal-video-empty">
        <Dumbbell size={28} strokeWidth={1.5} />
        <span>
          {exercise.custom
            ? "Özel egzersiz (video önizleme yok)"
            : "Video önizleme bu cihazda yerel medya klasörü bulunamadığı için gösterilemiyor."}
        </span>
      </div>
    );
  }

  return (
    <div className="gym-modal-video-stage">
      <video
        key={videoUrl}
        className="gym-modal-video"
        src={videoUrl}
        poster={stillUrl ?? undefined}
        preload="auto"
        autoPlay
        loop
        muted
        playsInline
        disablePictureInPicture
        onError={() => setFailed(true)}
      />
    </div>
  );
}

export function GymExercisesPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { catalogueReady, data } = useGymStore();
  const { toast } = useToast();
  const confirm = useConfirm();

  const [query, setQuery] = useState("");
  const [bodyPart, setBodyPart] = useState("all");
  const [equipment, setEquipment] = useState("all");
  const [category, setCategory] = useState("all");
  const [selectedMuscles, setSelectedMuscles] = useState<BodyMuscleSlug[]>([]);
  const [explorerOpen, setExplorerOpen] = useState(true);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);

  const [selected, setSelected] = useState<GymExerciseRaw | null>(null);

  const deferredQuery = useDeferredValue(query);
  const allExercises = useMemo(
    () => [...data.customExercises, ...getCachedCatalogue()],
    [catalogueReady, data.customExercises]
  );

  // Pre-normalize haystack once per catalogue update for <2ms keystroke search across 6,500+ exercises
  const indexedExercises = useMemo(
    () =>
      allExercises.map((ex) => ({
        ex,
        haystack: `${ex.n} ${ex.en ?? ""} ${labelBodyPart(ex.bp)} ${labelTarget(ex.tg)} ${labelEquipment(ex.eq)}`.toLocaleLowerCase("tr-TR")
      })),
    [allExercises]
  );

  const bodyPartOptions = useMemo(
    () => [
      { value: "all", label: "Tüm Bölgeler" },
      ...Object.entries(BODY_PART_LABELS)
        .sort((a, b) => a[1].localeCompare(b[1], "tr"))
        .map(([value, label]) => ({ value, label }))
    ],
    []
  );

  const equipmentOptions = useMemo(
    () => [
      { value: "all", label: "Tüm Ekipmanlar" },
      ...Object.entries(EQUIPMENT_LABELS)
        .sort((a, b) => a[1].localeCompare(b[1], "tr"))
        .map(([value, label]) => ({ value, label }))
    ],
    []
  );

  const categoryOptions = useMemo(
    () => [
      { value: "all", label: "Tüm Kategoriler" },
      ...Object.entries(CATEGORY_LABELS)
        .sort((a, b) => a[1].localeCompare(b[1], "tr"))
        .map(([value, label]) => ({ value, label }))
    ],
    []
  );

  const muscleCounts = useMemo(() => {
    const map: Partial<Record<BodyMuscleSlug, number>> = {};
    for (const ex of allExercises) {
      const slug = TARGET_TO_BODY_SLUG[ex.tg];
      if (slug) map[slug] = (map[slug] ?? 0) + 1;
    }
    return map;
  }, [allExercises]);

  const toggleMuscle = (slug: BodyMuscleSlug) => {
    setSelectedMuscles((prev) =>
      prev.includes(slug) ? prev.filter((m) => m !== slug) : [...prev, slug]
    );
    setVisibleLimit(PAGE_STEP);
  };

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLocaleLowerCase("tr-TR");
    const allowedTargets =
      selectedMuscles.length > 0
        ? new Set(selectedMuscles.flatMap((slug) => BODY_SLUG_TO_TARGETS[slug] ?? []))
        : null;

    const result: GymExerciseRaw[] = [];
    for (const { ex, haystack } of indexedExercises) {
      if (allowedTargets && !allowedTargets.has(ex.tg)) continue;
      if (bodyPart !== "all" && ex.bp !== bodyPart) continue;
      if (equipment !== "all" && ex.eq !== equipment) continue;
      if (category !== "all" && ex.cat !== category) continue;
      if (q && !haystack.includes(q)) continue;
      result.push(ex);
    }
    return result;
  }, [indexedExercises, deferredQuery, bodyPart, equipment, category, selectedMuscles]);

  const displayed = useMemo(() => filtered.slice(0, visibleLimit), [filtered, visibleLimit]);
  const hasFilters = Boolean(
    query.trim() ||
      bodyPart !== "all" ||
      equipment !== "all" ||
      category !== "all" ||
      selectedMuscles.length > 0
  );

  const resetFilters = () => {
    setQuery("");
    setBodyPart("all");
    setEquipment("all");
    setCategory("all");
    setSelectedMuscles([]);
    setVisibleLimit(PAGE_STEP);
  };

  const handleGenerateWorkoutFromMuscles = async () => {
    if (selectedMuscles.length === 0) return;
    if (data.activeSession) {
      const ok = await confirm({
        title: "Devam Eden Antrenman Var",
        description: `"${data.activeSession.name}" oturumu kapatılıp seçilen kaslar için yeni antrenman başlatılsın mı?`,
        confirmLabel: "Yenisini Başlat",
        cancelLabel: "Vazgeç",
        danger: true
      });
      if (!ok) return;
    }

    // Pick balanced strength exercises per selected muscle (up to 6 total)
    const picked: GymExerciseRaw[] = [];
    const seen = new Set<string>();
    const perMuscle = Math.max(1, Math.ceil(6 / selectedMuscles.length));

    for (const slug of selectedMuscles) {
      const targets = new Set(BODY_SLUG_TO_TARGETS[slug] ?? []);
      const pool = filtered.filter((e) => targets.has(e.tg) && e.cat === "strength");
      const fallbackPool = pool.length > 0 ? pool : filtered.filter((e) => targets.has(e.tg));
      for (const candidate of fallbackPool) {
        if (picked.length >= 6) break;
        if (seen.has(candidate.id)) continue;
        seen.add(candidate.id);
        picked.push(candidate);
        if (
          picked.filter((p) => targets.has(p.tg)).length >= perMuscle
        ) {
          break;
        }
      }
    }

    if (picked.length === 0) {
      toast({ variant: "warning", title: "Seçilen filtrelere uygun hareket bulunamadı." });
      return;
    }

    const title = selectedMuscles.map((s) => BODY_MUSCLE_LABELS[s]).slice(0, 3).join(" & ");
    const session = createSessionFromRoutine(
      {
        id: `gen-${Date.now()}`,
        name: `${title} Antrenmanı`,
        exercises: picked.map((ex) => ({
          exerciseId: ex.id,
          sets: 3,
          reps: "8-12",
          restSec: data.settings.defaultRestSec || 90
        }))
      },
      data.workouts
    );
    await gymActions.setActiveSession(session);
    toast({
      variant: "success",
      title: "Antrenman oluşturuldu",
      description: `${picked.length} hareket · ${title}`
    });
    ctx.navigate("workout");
  };

  return (
    <div className="gym-page">
      {/* Interactive Anatomical Muscle Explorer (toggle integrated in top-right) */}
      <section className="gym-panel">
        <div className="gym-panel-head gym-panel-head-compact">
          <div>
            <h2 className="gym-panel-title">Kasları Keşfet</h2>
            <p className="gym-panel-desc">
              {selectedMuscles.length > 0
                ? `Seçili: ${selectedMuscles.map((s) => BODY_MUSCLE_LABELS[s]).join(", ")}`
                : "Haritadan kas seçerek hareketleri filtrele veya anında antrenman oluştur."}
            </p>
          </div>
          <div className="gym-tags-row">
            {selectedMuscles.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelectedMuscles([])}
              >
                Temizle
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              rightIcon={explorerOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              onClick={() => setExplorerOpen((v) => !v)}
            >
              {explorerOpen ? "Gizle" : "Aç"}
            </Button>
          </div>
        </div>

        {explorerOpen && (
          <div className="gym-panel-body gym-explorer-body">
            <MuscleBodyMap
              selected={selectedMuscles}
              onToggleMuscle={toggleMuscle}
              silhouette={data.settings.bodySilhouette ?? "male"}
            />

            <div className="gym-explorer-pills">
              {BODY_MUSCLE_SLUGS.filter((slug) => (muscleCounts[slug] ?? 0) > 0).map((slug) => {
                const isSel = selectedMuscles.includes(slug);
                return (
                  <button
                    key={slug}
                    type="button"
                    className={`gym-split-chip ${isSel ? "is-active" : ""}`}
                    onClick={() => toggleMuscle(slug)}
                  >
                    <span>{BODY_MUSCLE_LABELS[slug]}</span>
                    <span className="gym-chip-count">{muscleCounts[slug]}</span>
                  </button>
                );
              })}
            </div>

            {selectedMuscles.length > 0 && (
              <Button
                variant="primary"
                size="md"
                leftIcon={<Sparkles size={14} />}
                onClick={() => void handleGenerateWorkoutFromMuscles()}
              >
                Seçilen Kaslardan Antrenman Oluştur ({selectedMuscles.length} kas)
              </Button>
            )}
          </div>
        )}
      </section>

      {/* Frameless Filter Bar */}
      <div className="gym-filter-bar">
        <div className="gym-filter-search">
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleLimit(PAGE_STEP);
            }}
            placeholder="Hareket, kas veya ekipman ara (örn. bench press, göğüs, dambıl)..."
            leftAddon={<Search size={14} />}
            rightAddon={
              query ? (
                <button
                  type="button"
                  className="search-clear-btn"
                  aria-label="Aramayı temizle"
                  onClick={() => setQuery("")}
                >
                  <X size={12} />
                </button>
              ) : undefined
            }
          />
        </div>

        <div className="gym-filter-selects">
          <div className="gym-filter-select">
            <Select
              value={bodyPart}
              backdrop
              searchable
              searchPlaceholder="Bölge ara..."
              onChange={(v) => {
                setBodyPart(v);
                setVisibleLimit(PAGE_STEP);
              }}
              options={bodyPartOptions}
            />
          </div>
          <div className="gym-filter-select">
            <Select
              value={equipment}
              backdrop
              searchable
              searchPlaceholder="Ekipman ara..."
              onChange={(v) => {
                setEquipment(v);
                setVisibleLimit(PAGE_STEP);
              }}
              options={equipmentOptions}
            />
          </div>
          <div className="gym-filter-select">
            <Select
              value={category}
              backdrop
              onChange={(v) => {
                setCategory(v);
                setVisibleLimit(PAGE_STEP);
              }}
              options={categoryOptions}
            />
          </div>
        </div>
      </div>

      {/* Results Meta Line */}
      <div className="gym-results-meta">
        <span>
          {catalogueReady
            ? `${filtered.length.toLocaleString("tr-TR")} hareket bulundu`
            : "Katalog yükleniyor..."}
          {filtered.length > displayed.length
            ? ` · ilk ${displayed.length} gösteriliyor`
            : ""}
        </span>
        {hasFilters && (
          <Button variant="secondary" size="sm" onClick={resetFilters}>
            Filtreleri Temizle
          </Button>
        )}
      </div>

      {/* Exercise Grid */}
      {!catalogueReady ? (
        <div className="gym-ex-grid">
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i} className="gym-ex-card is-skeleton" aria-hidden="true" />
          ))}
        </div>
      ) : displayed.length === 0 ? (
        <EmptyState
          icon={<Dumbbell size={26} />}
          title="Eşleşen hareket bulunamadı"
          description="Arama terimini veya filtreleri değiştirip tekrar deneyebilirsin."
          action={
            hasFilters ? (
              <Button variant="secondary" size="sm" onClick={resetFilters}>
                Filtreleri Sıfırla
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="gym-ex-grid">
            {displayed.map((ex) => (
              <button
                key={ex.id}
                type="button"
                className="gym-ex-card"
                onClick={() => setSelected(ex)}
              >
                <ExerciseThumb exercise={ex} mediaBaseUrl={data.settings.mediaBaseUrl} />
                <div className="gym-ex-card-copy">
                  <div className="gym-ex-card-title">{formatExerciseName(ex.n)}</div>
                  {ex.en && <div className="gym-ex-card-en">{ex.en}</div>}
                  <div className="gym-ex-card-tags">
                    <span className="gym-ex-tag is-target">{labelTarget(ex.tg)}</span>
                    <span className="gym-ex-tag">{labelEquipment(ex.eq)}</span>
                    {ex.custom && <span className="gym-ex-tag is-custom">Özel</span>}
                  </div>
                </div>
              </button>
            ))}
          </div>

          {filtered.length > displayed.length && (
            <div className="gym-load-more">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setVisibleLimit((n) => n + PAGE_STEP)}
              >
                Daha Fazla Göster ({(filtered.length - displayed.length).toLocaleString("tr-TR")} kaldı)
              </Button>
            </div>
          )}
        </>
      )}

      {/* Exercise Detail Modal (Top / Middle / Bottom) */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? formatExerciseName(selected.n) : ""}
        icon={<Dumbbell size={16} />}
        maxWidth={560}
        footer={
          <div className="gym-modal-footer">
            <span />
            <Button variant="secondary" size="sm" onClick={() => setSelected(null)}>
              Kapat
            </Button>
          </div>
        }
      >
        {selected && (
          <div className="gym-ex-detail">
            <ExerciseVideoStage
              exercise={selected}
              mediaBaseUrl={data.settings.mediaBaseUrl}
            />

            {selected.en && (
              <div className="gym-ex-detail-en">İngilizce: {selected.en}</div>
            )}

            <div className="gym-ex-meta-grid">
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Bölge</span>
                <span className="gym-ex-meta-val">{labelBodyPart(selected.bp)}</span>
              </div>
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Hedef Kas</span>
                <span className="gym-ex-meta-val is-accent">{labelTarget(selected.tg)}</span>
              </div>
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Ekipman</span>
                <span className="gym-ex-meta-val">{labelEquipment(selected.eq)}</span>
              </div>
              <div className="gym-ex-meta-cell">
                <span className="gym-ex-meta-lbl">Kategori</span>
                <span className="gym-ex-meta-val">{labelCategory(selected.cat)}</span>
              </div>
            </div>

            {selected.sm && selected.sm.length > 0 && (
              <div className="gym-ex-secondary">
                <span className="gym-ex-section-lbl">YARDIMCI KASLAR</span>
                <div className="gym-tags-row">
                  {selected.sm.map((m) => (
                    <Badge key={m} variant="neutral">
                      {labelTarget(m)}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {selected.ins && selected.ins.length > 0 && (
              <div className="gym-ex-steps-wrap">
                <span className="gym-ex-section-lbl">ADIM ADIM YAPILIŞ</span>
                <ol className="gym-ex-steps">
                  {selected.ins.map((step, idx) => (
                    <li key={idx} className="gym-ex-step">
                      <span className="gym-ex-step-num">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span className="gym-ex-step-text">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
