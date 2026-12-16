import { Badge, PageHeader, SectionCard } from "@malik/ui";
import { Engine3DLab } from "../components/Engine3DLab";
import { TURBOJET_STATIONS } from "../data/enginesUnit";

export function EngineLabPage() {
  return (
    <div className="aero-page">
      <PageHeader
        kicker="AERO 101 · THREE.JS 3D STÜDYOSU"
        title="3D Motor Laboratuvarı"
        description="6 temel uçak motoru mimarisini gerçek zamanlı kesit, patlatılmış görünüm, baypas oranı, thrust reverser, art yakıcı ve VTOL vektörleme ile incele."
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
        noPadding
      >
        <div className="aero-table-scroll">
          <table className="aero-table">
            <thead>
              <tr>
                <th>İstasyon</th>
                <th>Bölge</th>
                <th>Toplam Basınç</th>
                <th>Sıcaklık</th>
                <th>Eksenel Hız</th>
              </tr>
            </thead>
            <tbody>
              {TURBOJET_STATIONS.map((st) => (
                <tr key={st.id}>
                  <td>
                    <strong>{st.label}</strong>{" "}
                    <span className="aero-muted">({st.english})</span>
                  </td>
                  <td>
                    <Badge variant={st.zone === "Sıcak Bölge" ? "accent" : "neutral"}>
                      {st.zone}
                    </Badge>
                  </td>
                  <td>{st.pressureTrend}</td>
                  <td>{st.temperatureTrend}</td>
                  <td>{st.velocityTrend}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
