import { Dumbbell, Plus, Search, X } from "lucide-react";
import { Button, Input, Modal, Scroll } from "@malik/ui";
import { getExerciseStillUrl } from "../../catalogue";
import { labelEquipment, labelTarget, type GymExerciseRaw } from "../../types";
import { capitalizeFirst } from "./helpers";

export interface SwapExerciseModalProps {
  open: boolean;
  query: string;
  candidates: GymExerciseRaw[];
  mediaBaseUrl: string;
  brokenThumbs: Record<string, boolean>;
  onMarkBrokenThumb: (exerciseId: string) => void;
  onQueryChange: (q: string) => void;
  onSelect: (ex: GymExerciseRaw) => void;
  onClose: () => void;
}

/** Aynı hedef kas için alternatif hareket seçme modalı. */
export function SwapExerciseModal({
  open,
  query,
  candidates,
  mediaBaseUrl,
  brokenThumbs,
  onMarkBrokenThumb,
  onQueryChange,
  onSelect,
  onClose
}: SwapExerciseModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Hareketi Değiştir (Aynı Hedef Kas)"
      maxWidth={540}
      footer={
        <div className="gym-modal-footer">
          <span className="gym-editor-summary">{candidates.length} alternatif</span>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Vazgeç
          </Button>
        </div>
      }
    >
      <div className="gym-editor-stack">
        <Input
          leftAddon={<Search size={14} />}
          placeholder="Alternatif hareket veya ekipman ara (ör: dambıl, makine, kablo)..."
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
        />
        <Scroll mode="box" fadeEdges className="gym-picker-scroll">
          <div className="gym-picker-list">
            {candidates.map((ex) => {
              const thumb = !brokenThumbs[ex.id]
                ? getExerciseStillUrl(ex.id, mediaBaseUrl)
                : null;
              return (
                <div key={ex.id} className="gym-picker-row">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt=""
                      loading="lazy"
                      className="gym-picker-thumb"
                      onError={() => onMarkBrokenThumb(ex.id)}
                    />
                  ) : (
                    <div className="gym-picker-thumb-fallback" aria-hidden="true">
                      <Dumbbell size={14} strokeWidth={1.6} />
                    </div>
                  )}
                  <div className="gym-picker-copy">
                    <span className="gym-picker-name">{capitalizeFirst(ex.n)}</span>
                    <span className="gym-picker-sub">
                      {labelTarget(ex.tg)} · {labelEquipment(ex.eq)}
                    </span>
                  </div>
                  <Button variant="secondary" size="sm" onClick={() => onSelect(ex)}>
                    Seç
                  </Button>
                </div>
              );
            })}
            {candidates.length === 0 && (
              <div className="gym-editor-empty">Uygun alternatif bulunamadı.</div>
            )}
          </div>
        </Scroll>
      </div>
    </Modal>
  );
}

export interface AddExerciseModalProps {
  open: boolean;
  query: string;
  results: GymExerciseRaw[];
  totalCount: number;
  mediaBaseUrl: string;
  brokenThumbs: Record<string, boolean>;
  onMarkBrokenThumb: (exerciseId: string) => void;
  onQueryChange: (q: string) => void;
  onAdd: (ex: GymExerciseRaw) => void;
  onClose: () => void;
}

/** Antrenman ortasında yeni hareket ekleme modalı. */
export function AddExerciseModal({
  open,
  query,
  results,
  totalCount,
  mediaBaseUrl,
  brokenThumbs,
  onMarkBrokenThumb,
  onQueryChange,
  onAdd,
  onClose
}: AddExerciseModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Antrenmana Hareket Ekle"
      maxWidth={560}
      footer={
        <div className="gym-modal-footer">
          <span className="gym-editor-summary">
            {totalCount.toLocaleString("tr-TR")} egzersiz
          </span>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Tamam
          </Button>
        </div>
      }
    >
      <div className="gym-editor-stack">
        <Input
          leftAddon={<Search size={14} />}
          rightAddon={
            query ? (
              <button
                type="button"
                className="search-clear-btn"
                aria-label="Aramayı temizle"
                onClick={() => onQueryChange("")}
              >
                <X size={12} />
              </button>
            ) : undefined
          }
          placeholder="Hareket ara (ör: bench press, squat, barfiks)..."
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
        />
        <Scroll mode="box" fadeEdges className="gym-picker-scroll">
          <div className="gym-picker-list">
            {results.map((ex) => {
              const thumb = !brokenThumbs[ex.id]
                ? getExerciseStillUrl(ex.id, mediaBaseUrl)
                : null;
              return (
                <div key={ex.id} className="gym-picker-row">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt=""
                      loading="lazy"
                      className="gym-picker-thumb"
                      onError={() => onMarkBrokenThumb(ex.id)}
                    />
                  ) : (
                    <div className="gym-picker-thumb-fallback" aria-hidden="true">
                      <Dumbbell size={14} strokeWidth={1.6} />
                    </div>
                  )}
                  <div className="gym-picker-copy">
                    <span className="gym-picker-name">{capitalizeFirst(ex.n)}</span>
                    <span className="gym-picker-sub">
                      {labelTarget(ex.tg)} · {labelEquipment(ex.eq)}
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Plus size={13} />}
                    onClick={() => onAdd(ex)}
                  >
                    Ekle
                  </Button>
                </div>
              );
            })}
            {results.length === 0 && (
              <div className="gym-editor-empty">Aramana uygun egzersiz bulunamadı.</div>
            )}
          </div>
        </Scroll>
      </div>
    </Modal>
  );
}
