import { useState } from "react";
import type { HeatmapDay, YearHeatmapData } from "../gymAnalytics";
import { formatVolume } from "../workoutStats";

const CELL = 12;
const GAP = 3;
const STEP = CELL + GAP; // 15
const LEFT_PAD = 30;
const TOP_PAD = 18;
const PAD_RIGHT = 4;
const PAD_BOTTOM = 4;

function formatTurkishIso(iso: string): string {
  const ms = Date.parse(`${iso}T12:00:00`);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

export function ActivityHeatmap({
  data,
  unit
}: {
  data: YearHeatmapData;
  unit: "kg" | "lb";
}) {
  const [hovered, setHovered] = useState<HeatmapDay | null>(null);

  const numWeeks = data.weeks.length;
  const svgW = LEFT_PAD + numWeeks * STEP - GAP + PAD_RIGHT;
  const svgH = TOP_PAD + 7 * STEP - GAP + PAD_BOTTOM;

  // Avoid colliding month labels when the very first partial week is < 3 cols before the next month
  const cleanMonths = data.monthLabels.filter((m, idx) => {
    const next = data.monthLabels[idx + 1];
    if (idx === 0 && next && next.weekIndex - m.weekIndex < 3) return false;
    return true;
  });

  const dayRows: { row: number; label: string }[] = [
    { row: 0, label: "Pzt" },
    { row: 2, label: "Çar" },
    { row: 4, label: "Cum" }
  ];

  return (
    <div className="gym-hm-card-inner">
      <div className="gym-hm-scroll">
        <svg
          className="gym-hm-svg"
          viewBox={`0 0 ${svgW} ${svgH}`}
          role="img"
          aria-label="52 haftalık antrenman aktivite haritası"
        >
          {/* Month labels */}
          {cleanMonths.map((m, idx) => (
            <text
              key={`${m.label}-${idx}`}
              x={LEFT_PAD + m.weekIndex * STEP}
              y={11}
              className="gym-hm-svg-label"
            >
              {m.label}
            </text>
          ))}

          {/* Weekday labels */}
          {dayRows.map((d) => (
            <text
              key={d.label}
              x={0}
              y={TOP_PAD + d.row * STEP + CELL - 2}
              className="gym-hm-svg-label"
            >
              {d.label}
            </text>
          ))}

          {/* 52 × 7 crisp square cells */}
          {data.weeks.map((week, wIdx) =>
            week.map((day, dIdx) => {
              const x = LEFT_PAD + wIdx * STEP;
              const y = TOP_PAD + dIdx * STEP;
              const isHov = hovered?.iso === day.iso;
              return (
                <rect
                  key={day.iso}
                  x={x}
                  y={y}
                  width={CELL}
                  height={CELL}
                  rx={2.5}
                  ry={2.5}
                  className={`gym-hm-rect l${day.level} ${day.isToday ? "is-today" : ""} ${
                    day.isFuture ? "is-future" : ""
                  } ${isHov ? "is-hovered" : ""}`}
                  onMouseEnter={() => setHovered(day)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => setHovered(day)}
                />
              );
            })
          )}
        </svg>
      </div>

      {/* Live readout + Az → Çok legend */}
      <div className="gym-hm-footer">
        <div className="gym-hm-readout">
          {hovered ? (
            hovered.workouts > 0 ? (
              <>
                <strong>{formatTurkishIso(hovered.iso)}</strong>
                <span>·</span>
                <span>{hovered.workouts} antrenman</span>
                <span>·</span>
                <span>{hovered.durationMin} dk</span>
                <span>·</span>
                <span className="gym-hm-readout-accent">
                  {formatVolume(hovered.volume, unit)}
                </span>
              </>
            ) : (
              <>
                <strong>{formatTurkishIso(hovered.iso)}</strong>
                <span>·</span>
                <span>{hovered.isFuture ? "Gelecek gün" : "Antrenman kaydı yok"}</span>
              </>
            )
          ) : (
            <span>Detay için bir günün üzerine gel</span>
          )}
        </div>

        <div className="gym-hm-legend">
          <span>Az</span>
          <span className="gym-hm-swatch l0" />
          <span className="gym-hm-swatch l1" />
          <span className="gym-hm-swatch l2" />
          <span className="gym-hm-swatch l3" />
          <span className="gym-hm-swatch l4" />
          <span>Çok</span>
        </div>
      </div>
    </div>
  );
}
