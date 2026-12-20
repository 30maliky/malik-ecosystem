import { BookOpen } from "lucide-react";
import { Card } from "@malik/ui";
import "../gym.css";

const GUIDE_ITEMS = [
  {
    term: "Hareket Değiştir (Swap)",
    short: "Salonda makine/bench doluyken alternatifle anında değişim",
    detail:
      "Canlı antrenmandayken yapmak istediğin bench, kablo veya makine doluysa 'Değiştir' butonuna bas. Sistem otomatik olarak yalnızca aynı hedef kası çalıştıran alternatif hareketleri listeler; seçtiğinde set sayın ve düzenin bozulmadan hareket anında değişir."
  },
  {
    term: "Süperset",
    short: "İki hareketi dinlenmeden dönüşümlü yapmak",
    detail:
      "Örneğin Biceps Curl ile Triceps Pushdown'ı birbirine bağladığında (link ikonu) her iki hareket 'Süperset A' olarak işaretlenir. Birinin setini bitirip hemen diğerine geçerek antrenman süreni ciddi ölçüde kısaltabilirsin."
  },
  {
    term: "Tahmini 1RM (One-Rep Max)",
    short: "Tek tekrarda kaldırabileceğin maksimum teorik ağırlık",
    detail:
      "Epley formülüyle (Ağırlık × (1 + Tekrar/30)) hesaplanır. Örn: 80 kg × 8 tekrar ≈ 101.3 kg 1RM. Farklı tekrar sayılarındaki setlerini (ör. geçen hafta 75×10, bu hafta 80×8) adil biçimde kıyaslamanı sağlar."
  },
  {
    term: "PR (Personal Record / Kişisel Rekor)",
    short: "Bir harekette ulaştığın en yüksek güç seviyesi",
    detail:
      "Canlı antrenmanda bir çalışma setini ✓ ile işaretlediğinde, tahmini 1RM değerin geçmişteki tüm kayıtlarını geçerse sistem o sete anında turuncu PR rozeti koyar."
  },
  {
    term: "Yapısal Denge (Structural Balance)",
    short: "İtiş/Çekiş ve Ön/Arka bacak set dengesi",
    detail:
      "Sadece göğüs (itiş) çalışıp sırtı (çekiş) ihmal etmek omuz öne düşüklüğü ve sakatlık riski doğurur. İstatistikler → Yapısal Denge, son 28 günlük İtiş/Çekiş ve Ön Bacak/Arka Zincir oranını takip ederek dengesizlik oluştuğunda seni uyarır."
  },
  {
    term: "Hipertrofi Set Aralığı (MEV – MRV)",
    short: "Kas başına haftalık ideal çalışma seti sayısı",
    detail:
      "Bilimsel kas gelişimi araştırmalarına göre çoğu büyük kas grubu haftada 10–20 etkili çalışma seti aralığında en iyi büyür. Birincil kas 1.0 set, yardımcı kas 0.4 set olarak sayılır (ör. 3 set Bench Press = 3 Göğüs + 1.2 Triceps)."
  },
  {
    term: "Isınma (I) ve Drop Set (D)",
    short: "Set numarasına dokunarak set türünü değiştirme",
    detail:
      "Isınma setleri (I) eklemlerini hazırlar ama hacim/PR ve haftalık kas seti hesabına katılmaz. Drop set (D) ise tükenişten hemen sonra ağırlığı düşürüp devam ettiğin yoğunluk tekniğidir."
  },
  {
    term: "7 Günlük Trend & 21 Günlük Hız",
    short: "Su ve tuz dalgalanmalarından arındırılmış gerçek kilo gidişatı",
    detail:
      "Günlük tartılar tuz, karbonhidrat ve su tutulumu yüzünden bir günde ±1 kg oynayabilir. 7 günlük hareketli ortalama ve 21 günlük doğrusal regresyon hızı (kg/hafta), gerçekten yağ yakıp yakmadığını veya kas kazanıp kazanmadığını net gösterir."
  }
];

export function GymGuidePage() {
  return (
    <div className="gym-page">
      <Card
        variant="header"
        kicker="SPOR STÜDYOSU · REHBER"
        title="Spor Kılavuzu"
        description="Uygulamada geçen antrenman terimleri, bilimsel set aralıkları ve özelliklerin kısa açıklamaları."
      />

      <div className="gym-guide-grid">
        {GUIDE_ITEMS.map((item) => (
          <article key={item.term} className="gym-panel">
            <div className="gym-panel-head">
              <div>
                <h3 className="gym-panel-title">{item.term}</h3>
                <p className="gym-panel-desc">{item.short}</p>
              </div>
              <BookOpen size={15} className="gym-rest-ico-muted" />
            </div>
            <div className="gym-panel-body">
              <p className="gym-guide-text">{item.detail}</p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
