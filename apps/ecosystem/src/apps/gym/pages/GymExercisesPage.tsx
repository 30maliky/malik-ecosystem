import { useMemo, useState } from "react";
import { Dumbbell, Plus, Search, Trash2, X } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  Textarea,
  useConfirm,
  useToast
} from "@malik/ui";
import {
  getCachedCatalogue,
  getExerciseStillUrl,
  getExerciseVideoUrl
} from "../catalogue";
import { gymActions, useGymStore } from "../store";
import {
  BODY_PART_LABELS,
  CATEGORY_LABELS,
  EQUIPMENT_LABELS,
  TARGET_LABELS,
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
        autoPlay
        loop
        muted
        playsInline
        onError={() => setFailed(true)}
      />
    </div>
  );
}

export function GymExercisesPage() {
  const { catalogueReady, data } = useGymStore();
  const { toast } = useToast();
  const confirm = useConfirm();

  const [query, setQuery] = useState("");
  const [bodyPart, setBodyPart] = useState("all");
  const [equipment, setEquipment] = useState("all");
  const [category, setCategory] = useState("all");
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);

  const [selected, setSelected] = useState<GymExerciseRaw | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Create custom exercise form state
  const [newName, setNewName] = useState("");
  const [newBodyPart, setNewBodyPart] = useState("chest");
  const [newTarget, setNewTarget] = useState("pectorals");
  const [newEquipment, setNewEquipment] = useState("dumbbell");
  const [newCategory, setNewCategory] = useState("strength");
  const [newInstructions, setNewInstructions] = useState("");

  const allExercises = useMemo(() => {
    const base = getCachedCatalogue();
    return [...data.customExercises, ...base];
  }, [catalogueReady, data.customExercises]);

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
      { value: "__custom", label: `Özel Hareketlerim (${data.customExercises.length})` },
      ...Object.entries(CATEGORY_LABELS)
        .sort((a, b) => a[1].localeCompare(b[1], "tr"))
        .map(([value, label]) => ({ value, label }))
    ],
    [data.customExercises.length]
  );

  const targetOptions = useMemo(
    () =>
      Object.entries(TARGET_LABELS)
        .sort((a, b) => a[1].localeCompare(b[1], "tr"))
        .map(([value, label]) => ({ value, label })),
    []
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("tr-TR");
    return allExercises.filter((ex) => {
      if (bodyPart !== "all" && ex.bp !== bodyPart) return false;
      if (equipment !== "all" && ex.eq !== equipment) return false;
      if (category === "__custom") {
        if (!ex.custom) return false;
      } else if (category !== "all" && ex.cat !== category) {
        return false;
      }
      if (!q) return true;
      const haystack = `${ex.n} ${ex.en ?? ""} ${labelBodyPart(ex.bp)} ${labelTarget(ex.tg)} ${labelEquipment(ex.eq)}`.toLocaleLowerCase("tr-TR");
      return haystack.includes(q);
    });
  }, [allExercises, query, bodyPart, equipment, category]);

  const displayed = useMemo(() => filtered.slice(0, visibleLimit), [filtered, visibleLimit]);
  const hasFilters = Boolean(query.trim() || bodyPart !== "all" || equipment !== "all" || category !== "all");

  const resetFilters = () => {
    setQuery("");
    setBodyPart("all");
    setEquipment("all");
    setCategory("all");
    setVisibleLimit(PAGE_STEP);
  };

  const handleCreateSubmit = async () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      toast({ variant: "warning", title: "Hareket adı gerekli" });
      return;
    }
    const insLines = newInstructions
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const created: GymExerciseRaw = {
      id: `custom-${Date.now()}`,
      n: trimmed,
      bp: newBodyPart,
      tg: newTarget,
      eq: newEquipment,
      cat: newCategory,
      ...(insLines.length > 0 ? { ins: insLines } : {}),
      custom: true
    };
    await gymActions.addCustomExercise(created);
    setCreateOpen(false);
    setNewName("");
    setNewInstructions("");
    setSelected(created);
    toast({ variant: "success", title: "Özel hareket eklendi", description: trimmed });
  };

  const handleDeleteCustom = async (ex: GymExerciseRaw) => {
    const ok = await confirm({
      title: `"${formatExerciseName(ex.n)}" silinsin mi?`,
      description: "Bu özel hareket kütüphanenden kaldırılacak.",
      confirmLabel: "Sil",
      danger: true
    });
    if (!ok) return;
    await gymActions.deleteCustomExercise(ex.id);
    setSelected(null);
    toast({ variant: "info", title: "Özel hareket silindi" });
  };

  return (
    <div className="gym-page">
      <Card
        variant="header"
        kicker="SPOR STÜDYOSU · KÜTÜPHANE"
        title="Egzersiz Kütüphanesi"
        description="Bölge, hedef kas veya ekipmana göre ara; herhangi bir harekete tıklayıp döngülü video ve adım adım yapılışını incele."
        actions={
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus size={14} />}
            onClick={() => setCreateOpen(true)}
          >
            Özel Hareket
          </Button>
        }
      />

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
          <Button variant="ghost" size="sm" onClick={resetFilters}>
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
          description="Arama terimini veya filtreleri değiştirip tekrar deneyebilir ya da kendi özel hareketini ekleyebilirsin."
          action={
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              {hasFilters && (
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Filtreleri Sıfırla
                </Button>
              )}
              <Button variant="primary" size="sm" leftIcon={<Plus size={13} />} onClick={() => setCreateOpen(true)}>
                Özel Hareket Ekle
              </Button>
            </div>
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
            {selected?.custom ? (
              <Button
                variant="danger"
                size="sm"
                leftIcon={<Trash2 size={13} />}
                onClick={() => selected && void handleDeleteCustom(selected)}
              >
                Sil
              </Button>
            ) : (
              <span />
            )}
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

      {/* Create Custom Exercise Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Özel Hareket Ekle"
        icon={<Plus size={16} />}
        maxWidth={500}
        footer={
          <div className="gym-modal-footer">
            <span />
            <div style={{ display: "flex", gap: 8 }}>
              <Button variant="secondary" size="sm" onClick={() => setCreateOpen(false)}>
                Vazgeç
              </Button>
              <Button variant="primary" size="sm" onClick={() => void handleCreateSubmit()}>
                Kaydet
              </Button>
            </div>
          </div>
        }
      >
        <div className="gym-form-stack">
          <div className="gym-field">
            <label className="gym-field-lbl">Hareket Adı</label>
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Örn. Eğimli Dambıl Press"
            />
          </div>

          <div className="gym-field-row">
            <div className="gym-field">
              <label className="gym-field-lbl">Bölge</label>
              <Select
                value={newBodyPart}
                onChange={setNewBodyPart}
                options={bodyPartOptions.filter((o) => o.value !== "all")}
              />
            </div>
            <div className="gym-field">
              <label className="gym-field-lbl">Hedef Kas</label>
              <Select
                value={newTarget}
                searchable
                onChange={setNewTarget}
                options={targetOptions}
              />
            </div>
          </div>

          <div className="gym-field-row">
            <div className="gym-field">
              <label className="gym-field-lbl">Ekipman</label>
              <Select
                value={newEquipment}
                searchable
                onChange={setNewEquipment}
                options={equipmentOptions.filter((o) => o.value !== "all")}
              />
            </div>
            <div className="gym-field">
              <label className="gym-field-lbl">Kategori</label>
              <Select
                value={newCategory}
                onChange={setNewCategory}
                options={categoryOptions.filter((o) => o.value !== "all" && o.value !== "__custom")}
              />
            </div>
          </div>

          <div className="gym-field">
            <label className="gym-field-lbl">Yapılış Adımları (opsiyonel, her satır 1 adım)</label>
            <Textarea
              value={newInstructions}
              onChange={(e) => setNewInstructions(e.target.value)}
              rows={3}
              placeholder={"Sırtını sehpaya yasla.\nDambılları kontrollü şekilde yukarı it."}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
