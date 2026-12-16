import { PageHeader, SectionCard } from "@malik/ui";
import { Engine3DLab } from "../components/Engine3DLab";
import { TURBOJET_STATIONS } from "../data/enginesUnit";

export function EngineLabPage() {
  return (
    <div className="page-shell aero-page">
      <PageHeader
        kicker="AERO 101 · THREE.JS WEBGL STÜDYOSU"
        title="3D Motor Laboratuvarı"
        description="Bölüm 7'deki tüm temel uçak motoru mimarilerini gerçek zamanlı 3D kesit, patlatılmış görünüm, baypas oranı, itki tersleyici, art yakıcı ve VTOL vektörleme ile incele."
      />

      <Engine3DLab
        initialEngine="turbofan"
        initialCutaway={true}
        initialBypassRatio={9}
        initialHighlightStation="compressor"
        allowEngineSwitch={true}
      />

      <SectionCard
        title="Tek Şaftlı Turbojet İstasyon Referansı (Slayt 14)"
        description="Hava girişinden egzoz çıkışına kadar Toplam Basınç, Sıcaklık ve Eksenel Hızın fiziksel değişimi."
      >
        <div className="aero-station-ref-grid">
          {TURBOJET_STATIONS.map((st) => (
            <div key={st.id} className="aero-station-ref-card">
              <div className="aero-station-ref-top">
                <span className="aero-station-ref-name">{st.label}</span>
                <span className={`aero-zone-tag ${st.zone === "Sıcak Bölge" ? "is-hot" : ""}`}>
                  {st.zone}
                </span>
              </div>
              <p className="aero-station-ref-desc">{st.description}</p>
              <div className="aero-station-mini-metrics">
                <span>P: {st.pressureTrend}</span>
                <span>T: {st.temperatureTrend}</span>
                <span>V: {st.velocityTrend}</span>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}
