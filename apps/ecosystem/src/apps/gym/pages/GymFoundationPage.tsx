import { Badge, Button, Card } from "@malik/ui";
import type { AppRuntimeContext } from "../../../core/types";
import { getCachedCatalogue, getExerciseStillUrl, getExerciseVideoUrl } from "../catalogue";
import { useGymStore } from "../store";
import { labelBodyPart, labelEquipment, labelTarget } from "../types";
import "../gym.css";

export function GymFoundationPage({
  ctx,
  sectionTitle,
  sectionDesc
}: {
  ctx: AppRuntimeContext;
  sectionTitle: string;
  sectionDesc: string;
}) {
  const { catalogueReady, catalogueCount, data } = useGymStore();
  const sample = getCachedCatalogue().find((e) => e.id === "0025") ?? getCachedCatalogue()[0];
  const sampleVideo = sample ? getExerciseVideoUrl(sample.id, data.settings.mediaBaseUrl) : null;
  const sampleStill = sample ? getExerciseStillUrl(sample.id, data.settings.mediaBaseUrl) : null;

  return (
    <div className="gym-page">
      <Card
        variant="header"
        kicker="SPOR STÜDYOSU · ADIM 1 ALTYAPI"
        title={sectionTitle}
        description={sectionDesc}
        badges={
          <Badge variant={catalogueReady ? "success" : "warning"} dot>
            {catalogueReady ? `${catalogueCount.toLocaleString("tr-TR")} egzersiz hazır` : "Katalog yükleniyor..."}
          </Badge>
        }
      />

      <section className="gym-panel">
        <div className="gym-panel-head">
          <div>
            <h2 className="gym-panel-title">Altyapı &amp; Video Bağlantısı Testi</h2>
            <p className="gym-panel-desc">
              6.554 egzersiz Türkçe çevirileriyle lazy-load edildi; masaüstünde .mp4 videolar doğrudan yerel diskten akıyor.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => ctx.navigate("exercises")}>
            Egzersizlere Geç
          </Button>
        </div>

        <div className="gym-panel-body">
          {sample ? (
            <div className="gym-media-preview-row">
              {sampleVideo ? (
                <video
                  className="gym-demo-video"
                  src={sampleVideo}
                  poster={sampleStill ?? undefined}
                  autoPlay
                  loop
                  muted
                  playsInline
                />
              ) : (
                <div className="gym-demo-video" />
              )}
              <div className="gym-demo-meta">
                <div className="gym-demo-title">{sample.n}</div>
                <div className="gym-tags-row">
                  <Badge variant="accent">{labelBodyPart(sample.bp)}</Badge>
                  <Badge variant="neutral">{labelTarget(sample.tg)}</Badge>
                  <Badge variant="neutral">{labelEquipment(sample.eq)}</Badge>
                </div>
                {sample.ins?.[0] && <p className="gym-demo-sub">{sample.ins[0]}</p>}
              </div>
            </div>
          ) : (
            <p className="gym-demo-sub">Katalog yükleniyor...</p>
          )}
        </div>
      </section>
    </div>
  );
}
