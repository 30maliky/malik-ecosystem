import { useState } from "react";
import { Button, Modal, NumberInput, SegmentedControl } from "@malik/ui";
import { calculateBarbellPlates } from "../gymAnalytics";
import { estimateOneRepMax } from "../workoutStats";

export function PlateCalculatorContent({
  initialWeight = 60,
  barWeight = 20,
  unit = "kg"
}: {
  initialWeight?: number;
  barWeight?: number;
  unit?: "kg" | "lb";
}) {
  const [mode, setMode] = useState<"plates" | "1rm">("plates");
  const [target, setTarget] = useState(Math.max(barWeight, initialWeight || 60));
  const [bar, setBar] = useState(barWeight);
  const [ormWeight, setOrmWeight] = useState(Math.max(20, initialWeight || 60));
  const [ormReps, setOrmReps] = useState(8);

  const result = calculateBarbellPlates(target, bar, unit);
  const est1RM = estimateOneRepMax(ormWeight, ormReps);

  const flatSidePlates: { weight: number; color: string }[] = [];
  for (const p of result.perSide) {
    for (let i = 0; i < p.count; i++) {
      flatSidePlates.push({ weight: p.weight, color: p.color });
    }
  }

  const pctRows = [
    { pct: 95, reps: "2 tkr" },
    { pct: 90, reps: "3–4 tkr" },
    { pct: 85, reps: "5–6 tkr" },
    { pct: 80, reps: "7–8 tkr" },
    { pct: 75, reps: "9–10 tkr" },
    { pct: 70, reps: "11–12 tkr" }
  ];

  return (
    <div className="gym-plate-stack">
      <SegmentedControl
        value={mode}
        onChange={(v) => setMode(v === "1rm" ? "1rm" : "plates")}
        options={[
          { value: "plates", label: "Plaka Hesaplayıcı" },
          { value: "1rm", label: "1RM Hesaplayıcı" }
        ]}
      />

      {mode === "plates" ? (
        <>
          <div className="gym-field-row">
            <div className="gym-field">
              <span className="gym-field-lbl">Hedef Ağırlık</span>
              <NumberInput
                value={target}
                min={bar}
                max={400}
                step={2.5}
                suffix={unit}
                onChange={setTarget}
              />
            </div>
            <div className="gym-field">
              <span className="gym-field-lbl">Bar Ağırlığı</span>
              <NumberInput
                value={bar}
                min={0}
                max={45}
                step={2.5}
                suffix={unit}
                onChange={setBar}
              />
            </div>
          </div>

          {/* Visual Barbell Diagram */}
          <div className="gym-barbell-stage">
            <div className="gym-barbell-side is-left">
              {[...flatSidePlates].reverse().map((p, idx) => (
                <div
                  key={`l-${idx}`}
                  className="gym-plate-disc"
                  style={{
                    height: `${Math.max(30, Math.min(72, 26 + p.weight * 1.9))}px`,
                    borderColor: p.color
                  }}
                  title={`${p.weight} ${unit}`}
                >
                  <span>{p.weight}</span>
                </div>
              ))}
            </div>
            <div className="gym-barbell-shaft">
              <span>
                {bar} {unit} bar
              </span>
            </div>
            <div className="gym-barbell-side is-right">
              {flatSidePlates.map((p, idx) => (
                <div
                  key={`r-${idx}`}
                  className="gym-plate-disc"
                  style={{
                    height: `${Math.max(30, Math.min(72, 26 + p.weight * 1.9))}px`,
                    borderColor: p.color
                  }}
                  title={`${p.weight} ${unit}`}
                >
                  <span>{p.weight}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="gym-plate-summary">
            {result.perSide.length === 0 ? (
              <span>Sadece boş bar ({bar} {unit}).</span>
            ) : (
              <span>
                <strong>Her bir tarafa:</strong>{" "}
                {result.perSide.map((p) => `${p.count}×${p.weight}`).join(" + ")} {unit} · Toplam{" "}
                <strong>
                  {result.achievableWeight} {unit}
                </strong>
                {result.remainder > 0 ? ` (${result.remainder} ${unit} eksik)` : ""}
              </span>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="gym-field-row">
            <div className="gym-field">
              <span className="gym-field-lbl">Kaldırılan Ağırlık</span>
              <NumberInput
                value={ormWeight}
                min={2.5}
                max={500}
                step={2.5}
                suffix={unit}
                onChange={setOrmWeight}
              />
            </div>
            <div className="gym-field">
              <span className="gym-field-lbl">Tekrar</span>
              <NumberInput
                value={ormReps}
                min={1}
                max={30}
                step={1}
                onChange={(v) => setOrmReps(Math.round(v))}
              />
            </div>
          </div>

          <div className="gym-orm-hero">
            <span className="gym-ex-meta-lbl">TAHMİNİ 1 TEKRAR MAKSİMUM (1RM)</span>
            <span className="gym-orm-hero-val">
              {est1RM} <small>{unit}</small>
            </span>
          </div>

          <div className="gym-orm-grid">
            {pctRows.map((r) => (
              <div key={r.pct} className="gym-orm-cell">
                <span className="gym-orm-pct">%{r.pct}</span>
                <strong>
                  {Math.round((est1RM * r.pct) / 100 / 0.5) * 0.5} {unit}
                </strong>
                <span className="gym-orm-reps">{r.reps}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function PlateCalculatorModal({
  open,
  onClose,
  initialWeight = 60,
  barWeight = 20,
  unit = "kg"
}: {
  open: boolean;
  onClose: () => void;
  initialWeight?: number;
  barWeight?: number;
  unit?: "kg" | "lb";
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Plaka & 1RM Hesaplayıcı"
      maxWidth={520}
      footer={
        <div className="gym-modal-footer">
          <span />
          <Button variant="secondary" size="sm" onClick={onClose}>
            Kapat
          </Button>
        </div>
      }
    >
      <PlateCalculatorContent initialWeight={initialWeight} barWeight={barWeight} unit={unit} />
    </Modal>
  );
}
