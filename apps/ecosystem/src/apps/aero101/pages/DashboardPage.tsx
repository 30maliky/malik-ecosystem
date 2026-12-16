import { ArrowRight, BookOpen, Box, CheckCircle2, HelpCircle } from "lucide-react";
import { Badge, Button, PageHeader, Progress, SectionCard, StatGrid } from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { ENGINES_META, ENGINES_QUESTIONS, ENGINES_SECTIONS, ENGINE_3D_CATALOG } from "../data/enginesUnit";
import { aeroActions, useAeroStore } from "../store";

export function DashboardPage({ ctx }: { ctx: AppRuntimeContext }) {
  const { progress, activeSectionId } = useAeroStore();

  const totalSections = ENGINES_SECTIONS.length;
  const completedCount = progress.completedSections.length;
  const completionPct = Math.round((completedCount / Math.max(totalSections, 1)) * 100);

  const totalQuestions = ENGINES_QUESTIONS.length;
  const correctQuestions = Object.values(progress.questionStatus).filter((s) => s === "correct").length;
  const wrongQuestions = Object.values(progress.questionStatus).filter((s) => s === "wrong").length;

  const activeSection =
    ENGINES_SECTIONS.find((s) => s.id === activeSectionId) ?? ENGINES_SECTIONS[0]!;

  return (
    <div className="page-shell aero-page">
      <PageHeader
        kicker={`${ENGINES_META.courseCode} · ${ENGINES_META.instructor}`}
        title={`Bölüm ${ENGINES_META.unitNumber}: ${ENGINES_META.unitTitle}`}
        description={`Drive'daki ${ENGINES_META.sourceFile} (${ENGINES_META.slideCount} slayt) ders notlarından hazırlanan etkileşimli 3D Three.js motor laboratuvarı, konu anlatımı ve sınav soru atölyesi.`}
        actions={
          <div className="aero-hero-actions">
            <Button
              variant="primary"
              onClick={() => {
                aeroActions.setActiveSection(activeSection.id);
                ctx.navigate("study");
              }}
            >
              <BookOpen size={15} strokeWidth={1.75} />
              Konuya Devam Et
            </Button>
            <Button variant="secondary" onClick={() => ctx.navigate("lab")}>
              <Box size={15} strokeWidth={1.75} />
              3D Motor Laboratuvarı
            </Button>
          </div>
        }
      />

      <StatGrid
        items={[
          {
            id: "sections",
            label: "Bölüm İlerlemesi",
            value: `${completedCount}/${totalSections}`,
            meta: `%${completionPct} tamamlandı`
          },
          {
            id: "models3d",
            label: "3D Motor Modeli",
            value: String(ENGINE_3D_CATALOG.length),
            meta: "Three.js canlı WebGL kesit"
          },
          {
            id: "questions",
            label: "Soru Başarısı",
            value: `${correctQuestions}/${totalQuestions}`,
            meta: wrongQuestions > 0 ? `${wrongQuestions} tekrar bekliyor` : "Sınav hazır"
          },
          {
            id: "slides",
            label: "Kaynak Kapsamı",
            value: `${ENGINES_META.slideCount} slayt`,
            meta: "L07-Engines.pdf"
          }
        ]}
      />

      <SectionCard
        title="Bölüm 7: Engines — Ders Haritası"
        description="Tüm başlıklar GTU AERO 101 slayt sırasına göre 9 yapılandırılmış kısımda toplandı."
        action={<Badge variant="accent">%{completionPct}</Badge>}
      >
        <div className="aero-progress-wrap">
          <Progress value={completionPct} />
        </div>

        <div className="aero-section-grid">
          {ENGINES_SECTIONS.map((sec) => {
            const done = progress.completedSections.includes(sec.id);
            const has3d = sec.blocks.some((b) => b.type === "diagram3d");
            return (
              <button
                key={sec.id}
                type="button"
                className={`aero-section-card ${done ? "is-done" : ""}`}
                onClick={() => {
                  aeroActions.setActiveSection(sec.id);
                  ctx.navigate("study");
                }}
              >
                <div className="aero-section-card-top">
                  <span className="aero-section-num">{sec.number}</span>
                  <div className="aero-section-badges">
                    {has3d && <Badge variant="accent">3D</Badge>}
                    {done && (
                      <span className="aero-done-icon" aria-label="Tamamlandı">
                        <CheckCircle2 size={15} strokeWidth={2} />
                      </span>
                    )}
                  </div>
                </div>
                <div className="aero-section-card-title">{sec.title}</div>
                <div className="aero-section-card-sub">{sec.slideRange} · {sec.englishTitle}</div>
                <p className="aero-section-card-desc">{sec.summary}</p>
                <div className="aero-section-card-foot">
                  <span>Çalış</span>
                  <ArrowRight size={14} strokeWidth={1.75} />
                </div>
              </button>
            );
          })}
        </div>
      </SectionCard>

      <SectionCard
        title="Hızlı Erişim"
        description="İnteraktif 3D laboratuvar veya AERO 101 sınav soruları ile pekiştir."
      >
        <div className="aero-quick-grid">
          <button type="button" className="aero-quick-card" onClick={() => ctx.navigate("lab")}>
            <div className="aero-quick-icon">
              <Box size={18} strokeWidth={1.75} />
            </div>
            <div className="aero-quick-copy">
              <div className="aero-quick-title">3D Motor Laboratuvarı (Three.js)</div>
              <div className="aero-quick-desc">
                Turbofan, Turbojet + Afterburner, Turboprop, Ramjet, Roket ve VTOL lülelerini 360° kesit, patlatılmış görünüm ve canlı hava akışıyla incele.
              </div>
            </div>
            <ArrowRight size={16} className="aero-quick-arrow" />
          </button>

          <button type="button" className="aero-quick-card" onClick={() => ctx.navigate("questions")}>
            <div className="aero-quick-icon">
              <HelpCircle size={18} strokeWidth={1.75} />
            </div>
            <div className="aero-quick-copy">
              <div className="aero-quick-title">Soru Atölyesi ({totalQuestions} Soru)</div>
              <div className="aero-quick-desc">
                İstasyon profilleri, BPR, thrust reverser, art yakıcı, gürültü bastırma ve VTOL C.G. dengesi üzerine adım adım çözümlü testler.
              </div>
            </div>
            <ArrowRight size={16} className="aero-quick-arrow" />
          </button>
        </div>
      </SectionCard>
    </div>
  );
}
