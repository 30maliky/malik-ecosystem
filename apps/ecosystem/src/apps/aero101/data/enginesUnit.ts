import type { AeroQuestion, AeroSection, EngineModel3DId, EngineStationId } from "../types";

export const ENGINES_META = {
  courseCode: "AERO 101",
  courseTitle: "Introduction to Aerospace Engineering",
  unitNumber: 7,
  unitTitle: "Engines (Uçak Motorları)",
  instructor: "Asst. Prof. Onur Son · GTU",
  slideCount: 75,
  sourceFile: "L07-Engines.pdf"
};

export interface StationProfileInfo {
  id: EngineStationId;
  label: string;
  english: string;
  zone: "Soğuk Bölge" | "Sıcak Bölge";
  pressureTrend: string;
  temperatureTrend: string;
  velocityTrend: string;
  pressureLevel: number;
  temperatureLevel: number;
  velocityLevel: number;
  description: string;
}

export const TURBOJET_STATIONS: StationProfileInfo[] = [
  {
    id: "intake",
    label: "Giriş",
    english: "Intake / Diffuser",
    zone: "Soğuk Bölge",
    pressureTrend: "Hafif artış (Ram)",
    temperatureTrend: "Ortam (~15 °C)",
    velocityTrend: "Düzgünleştirilir",
    pressureLevel: 18,
    temperatureLevel: 12,
    velocityLevel: 28,
    description:
      "Dış ortam havasını minimum kayıpla toplar, kompresör girişine homojen ve kararlı akış sağlar."
  },
  {
    id: "fan",
    label: "Fan",
    english: "Bypass Fan",
    zone: "Soğuk Bölge",
    pressureTrend: "1.4–1.8× artış",
    temperatureTrend: "Düşük (~50 °C)",
    velocityTrend: "Geniş kütle, ılımlı hız",
    pressureLevel: 34,
    temperatureLevel: 18,
    velocityLevel: 44,
    description:
      "Yüksek baypaslı turbofanlarda havanın büyük kısmını çekirdek dışından geçirerek toplam itkinin %70–%85'ini üretir."
  },
  {
    id: "compressor",
    label: "Kompresör",
    english: "Axial / Centrifugal Compressor",
    zone: "Soğuk Bölge",
    pressureTrend: "Keskin zirve",
    temperatureTrend: "Sıkıştırmayla artış (~500 °C)",
    velocityTrend: "Kontrollü sabit eksenel",
    pressureLevel: 96,
    temperatureLevel: 48,
    velocityLevel: 38,
    description:
      "Rotor + stator kademeleriyle basıncı zirveye taşır. Aksiyal tipte akış mile paralel, santrifüj tipte mile diktir."
  },
  {
    id: "combustor",
    label: "Yanma Odası",
    english: "Combustion Chamber",
    zone: "Sıcak Bölge",
    pressureTrend: "Sabite yakın (hafif kayıp)",
    temperatureTrend: "Zirve (~2000 °C alev)",
    velocityTrend: "Düşük (alev sönmemesi için)",
    pressureLevel: 90,
    temperatureLevel: 100,
    velocityLevel: 34,
    description:
      "Sürekli yanma bölgesi. Birincil, ikincil ve seyreltme delikleri sıcaklığı türbinin dayanacağı seviyeye dengeler."
  },
  {
    id: "turbine",
    label: "Türbin",
    english: "HP / LP Turbine",
    zone: "Sıcak Bölge",
    pressureTrend: "Keskin düşüş (iş çekilir)",
    temperatureTrend: "Genleşmeyle düşüş",
    velocityTrend: "Kılavuz kanatlarda artış",
    pressureLevel: 46,
    temperatureLevel: 68,
    velocityLevel: 62,
    description:
      "Sıcak gazdan mekanik iş çekerek ortak şaft üzerinden kompresörü (ve turbofanda fanı) döndürür."
  },
  {
    id: "nozzle",
    label: "Egzoz Lülesi",
    english: "Exhaust / Propelling Nozzle",
    zone: "Sıcak Bölge",
    pressureTrend: "Ortam basıncına iner",
    temperatureTrend: "Yüksek (~600 °C)",
    velocityTrend: "Keskin zirve (jet hızı)",
    pressureLevel: 16,
    temperatureLevel: 54,
    velocityLevel: 98,
    description:
      "Kalan basınç enerjisini kinetik enerjiye çevirir; gazı yüksek hızla geriye atarak Newton'un 3. yasasıyla itki üretir."
  }
];

export interface Engine3DCatalogItem {
  id: EngineModel3DId;
  name: string;
  shortLabel: string;
  category: string;
  speedRegime: string;
  thrustSource: string;
  summary: string;
}

export const ENGINE_3D_CATALOG: Engine3DCatalogItem[] = [
  {
    id: "turbofan",
    name: "Yüksek Baypaslı Turbofan",
    shortLabel: "Turbofan",
    category: "Ticari Yolcu",
    speedRegime: "Mach 0.75–0.85",
    thrustSource: "%70–%85 Soğuk Fan",
    summary:
      "Çift şaftlı (LP/HP) mimari. Büyük hava kütlesini ılımlı hızla iterek yüksek verim ve düşük gürültü sağlar."
  },
  {
    id: "turbojet",
    name: "Turbojet + Art Yakıcı",
    shortLabel: "Turbojet",
    category: "Süpersonik Savaş",
    speedRegime: "Mach 1.2–2.2+",
    thrustSource: "%100 Sıcak Çekirdek",
    summary:
      "Tüm hava çekirdekten geçer. Art yakıcı açıldığında değişken lüle genişler ve şok elmaslı ek itki üretilir."
  },
  {
    id: "turboprop",
    name: "Turboprop",
    shortLabel: "Turboprop",
    category: "Bölgesel & Kargo",
    speedRegime: "Mach 0.40–0.60",
    thrustSource: "%80–%90 Açık Pervane",
    summary:
      "Gaz türbini çekirdeği redüksiyon dişli kutusu üzerinden burulmuş airfoil pervaneyi döndürür."
  },
  {
    id: "ramjet",
    name: "Ramjet / Scramjet",
    shortLabel: "Ramjet",
    category: "Süpersonik Füze",
    speedRegime: "Mach 2.0–5.0+",
    thrustSource: "Döner Parçasız Ram",
    summary:
      "Kompresör ve türbin yoktur. İleri hızla sıkıştırılan hava alev tutucularda yakılıp daralan–genişleyen lüleden atılır."
  },
  {
    id: "rocket",
    name: "Roket Motoru (De Laval)",
    shortLabel: "Roket",
    category: "Uzay & Vakum",
    speedRegime: "Yörünge / Vakum",
    thrustSource: "Yakıt + Oksitleyici",
    summary:
      "Hava solumayan itki sistemi. Kendi oksitleyicisini taşır; boğaz (A*) ve çan lüle (Ae) ile vakumda çalışır."
  },
  {
    id: "vtol",
    name: "VTOL Döner Lüle (3-Bearing)",
    shortLabel: "VTOL",
    category: "Dikey İniş/Kalkış",
    speedRegime: "0 kt Hover → Seyir",
    thrustSource: "Vektörel Lüle + LiftFan",
    summary:
      "Arka lüle 0°–90° dönerken öndeki şaft tahrikli LiftFan net dikey kuvveti Ağırlık Merkezinden (C.G.) geçirir."
  }
];

export const ENGINES_SECTIONS: AeroSection[] = [
  {
    id: "classification-piston",
    number: "7.1",
    shortTitle: "Pistonlu Motorlar",
    title: "Motor Sınıflandırması ve Pistonlu Motorlar",
    englishTitle: "Engine Classification & Reciprocating Engines",
    summary:
      "Uçak motorlarının iki temel ailesi (pistonlu vs. jet), 4 zamanlı kesikli çevrim ve silindir mimarileri.",
    whyLearn:
      "Bir uçağın sürüklemeyi (Drag) yenip havada kalabilmesi için itkiye (Thrust) ihtiyacı vardır. Jet motorlarının neden icat edildiğini anlamak için önce ilk nesil pistonlu motorların mekanik sınırlarını görmek gerekir.",
    examFocus: [
      "Pistonlu motorların 5 silindir mimarisi (Inline, Horizontally Opposed, V-type, Radial, Wankel).",
      "4 zamanlı çevrimin neden 'kesikli (intermittent)' olduğu ve sırası (Emme → Sıkıştırma → Yanma → Egzoz).",
      "Pistonlu motorların avantajları (ucuz, düşük yakıt) vs. dezavantajları (ağır, titreşimli, yüksek hızda verim kaybı)."
    ],
    terms: [
      { term: "Reciprocating Engine", meaning: "Pistonun silindir içinde ileri–geri hareketiyle güç üreten motor." },
      { term: "Intermittent Cycle", meaning: "Dört stroktan yalnızca yanma strokunda iş üretilen kesikli çevrim." },
      { term: "Crankshaft", meaning: "Pistonun doğrusal hareketini pervaneyi çeviren dönme hareketine dönüştüren mil." }
    ],
    blocks: [
      {
        type: "concept",
        title: "İki Ana Motor Ailesi ve Enerji Dönüşümü",
        paragraphs: [
          "Uçak itki sistemleri temelde iki aileye ayrılır: **Pistonlu (Reciprocating) Motorlar** ve **Jet Motorları**. Pistonlu motorlarda yakıt–oksijen karışımındaki kimyasal enerji önce pistonun doğrusal kinetik enerjisine, oradan krank miliyle dönme hareketine ve son olarak pervaneye aktarılır.",
          "Silindir yerleşimine göre beş klasik pistonlu mimari vardır: **Inline (Sıralı)**, **Horizontally Opposed (Karşılıklı Yatay / Boxer)**, **V-Type**, **Radial (Yıldız)** ve döner pistonlu **Wankel (Rotary)**."
        ]
      },
      {
        type: "steps",
        title: "Dört Zamanlı Güç Çevrimi (Four-Stroke Intermittent Cycle)",
        items: [
          {
            badge: "1 · Emme",
            title: "Air / Fuel Intake",
            detail: "Emme supabı açılır, piston aşağı inerek silindire hava–yakıt karışımı çeker."
          },
          {
            badge: "2 · Sıkıştırma",
            title: "Compression",
            detail: "Supaplar kapalıyken piston yukarı çıkar; karışımın basıncı ve sıcaklığı artar."
          },
          {
            badge: "3 · Yanma",
            title: "Combustion (Power Stroke)",
            detail: "Piston üst ölü noktada (TDC) iken buji ateşler; genleşen gaz pistonu aşağı iterek net iş üretir."
          },
          {
            badge: "4 · Egzoz",
            title: "Exhaust",
            detail: "Egzoz supabı açılır, piston yukarı çıkarak yanmış gazları dışarı atar."
          }
        ]
      },
      {
        type: "compare",
        title: "Pistonlu Motorlar: Avantajlar ve Kısıtlar",
        columns: ["Avantajları", "Dezavantajları"],
        rows: [
          ["Üretim ve bakım maliyeti düşüktür (ucuzdur).", "Ürettikleri itki kuvvetine oranla çok ağırdırlar."],
          ["Düşük uçuş hızlarında yakıt tüketimi ekonomiktir.", "Yüksek gürültü ve mekanik titreşim üretirler."],
          ["Genel havacılık ve eğitim uçakları için idealdir.", "Uçuş hızı arttıkça aerodinamik ve itki verimi hızla düşer."]
        ]
      },
      {
        type: "checkpoint",
        id: "cp-piston-1",
        prompt: "Pistonlu motorların çevrimi neden jet motorlarından farklı olarak 'kesikli (intermittent)' kabul edilir?",
        options: [
          "Yakıt yalnızca her dört stroktan birinde (yanma strokunda) net iş üretir.",
          "Pervane yalnızca kalkış sırasında döner.",
          "Hava akışı yüksek irtifada tamamen kesilir.",
          "Krank mili her turda yön değiştirir."
        ],
        correctIndex: 0,
        explanation:
          "Dört zamanlı pistonlu motorlarda emme, sıkıştırma, yanma ve egzoz aynı silindir içinde sırayla gerçekleşir; yalnızca yanma stroku güç üretir. Jet motorlarında ise bu dört süreç ayrı bileşenlerde eşzamanlı ve sürekli (continuous) işler."
      }
    ]
  },
  {
    id: "jet-principles-components",
    number: "7.2",
    shortTitle: "Jet İtki ve 5 Bileşen",
    title: "Jet İtki Prensibi, 5 Bileşen ve İstasyon Profili",
    englishTitle: "Jet Propulsion, 5 Core Components & Station Profile",
    summary:
      "Newton'un 3. yasası, soğuk/sıcak bölge ayrımı, aksiyal vs. santrifüj kompresör ve eksenel basınç–sıcaklık–hız profili.",
    whyLearn:
      "Tüm gaz türbinli motorlar (turbojet, turbofan, turboprop, turboshaft) aynı 5 çekirdek bileşenden türetilir. Bu 5 istasyonda basınç, sıcaklık ve hızın nasıl değiştiğini bilmek sınavın en kritik sorusunu garantiler.",
    examFocus: [
      "İstasyon profili: Basınç nerede zirve yapar (Kompresör çıkışı), Sıcaklık nerede (Yanma odası), Hız nerede (Egzoz lülesi)?",
      "Soğuk Bölge (Intake + Compressor) vs. Sıcak Bölge (Combustor + Turbine + Exhaust).",
      "Aksiyal kompresör (akış mile paralel) vs. Santrifüj kompresör (akış mile dik) farkı."
    ],
    terms: [
      { term: "Newton's 3rd Law", meaning: "Gazın geriye itilmesine eşit ve zıt yönde ileri itki (Thrust) oluşması." },
      { term: "Axial Compressor", meaning: "Havanın dönme eksenine paralel aktığı çok kademeli kompresör." },
      { term: "Centrifugal Compressor", meaning: "Havanın merkezden dışa doğru dönme eksenine dik yönlendirildiği kompresör." }
    ],
    blocks: [
      {
        type: "concept",
        title: "Sürekli Çevrim ve Etki–Tepki Yasası",
        paragraphs: [
          "Jet motorlarında yanma enerjisi mekanik bir pistona değil doğrudan **egzoz gazı akışına** aktarılır. Motor önden aldığı hava kütlesini hızlandırıp arkaya püskürtür; **Newton'un 3. Yasası** gereği ileri yönlü itki (Thrust) doğar.",
          "Beş temel bileşen iki termal bölgeye ayrılır: **Soğuk Bölge** (`Intake`, `Compressor`) ve **Sıcak Bölge** (`Combustion Chamber`, `Turbine`, `Exhaust Nozzle`). Türbin, sıcak gazdan yalnızca kompresörü (ve varsa fan/pervaneyi) döndürecek kadar iş çeker; geri kalan enerji egzoz lülesinde yüksek hızlı jete dönüşür."
        ]
      },
      {
        type: "formula",
        label: "Temel Jet İtki Denklemi (Basınç Dengeli Lüle)",
        latex: "F = \\dot{m}\\,(V_e - V_0)",
        intuition:
          "Aynı itkiyi üretmenin iki yolu vardır: küçük hava kütlesini aşırı hızlandırmak (turbojet — gürültülü, verimsiz) veya dev hava kütlesini ılımlı hızlandırmak (turbofan — sessiz, verimli).",
        variables: [
          { symbol: "F", meaning: "Net itki kuvveti (Thrust)", unit: "N" },
          { symbol: "\\dot{m}", meaning: "Hava kütlesel debisi (Mass flow rate)", unit: "kg/s" },
          { symbol: "V_e", meaning: "Egzoz çıkış hızı (Exit velocity)", unit: "m/s" },
          { symbol: "V_0", meaning: "Uçuş / serbest akış hızı", unit: "m/s" }
        ]
      },
      {
        type: "compare",
        title: "Aksiyal (Axial) vs. Santrifüj (Centrifugal) Kompresör",
        columns: ["Özellik", "Aksiyal Kompresör", "Santrifüj Kompresör"],
        rows: [
          ["Akış Yönü", "Dönme eksenine paralel", "Dönme eksenine dik (radyal dışa)"],
          ["Yapı", "Çok kademeli rotor + stator diskleri", "Impeller (çark) + difüzör"],
          ["Ön Kesit", "Dar, düşük aerodinamik sürükleme", "Geniş çaplı"],
          ["Kullanım", "Yolcu ve savaş uçakları", "Küçük jetler, helikopterler, APU"]
        ]
      },
      {
        type: "callout",
        tone: "accent",
        title: "Tek Şaftlı Turbojet İstasyon Profili Özeti",
        body: "**Toplam Basınç** kompresör çıkışında zirveye ulaşır. **Sıcaklık** yanma odasında (~2000 °C alev) zirve yapar, seyreltme havası ve türbinle düşer. **Eksenel Hız** ise kompresör/yanmada sakin kalıp **egzoz lülesinde** keskin sıçrama yapar."
      },
      {
        type: "diagram3d",
        preset: {
          engine: "turbojet",
          title: "3D Kesit: 5 Temel Bileşen ve İstasyon Profili",
          caption: "Sağ panelden istasyonlara tıkla ve her bölgede P, T, V çubuklarının nasıl değiştiğini 3D kesit üzerinde izle.",
          experimentPrompt: "Önce tahmin et: Kompresör → Yanma Odası → Lüle geçişinde hangi büyüklük nerede zirve yapar? Sağdaki istasyon düğmeleriyle doğrula.",
          cutaway: true,
          highlightStation: "compressor"
        }
      },
      {
        type: "checkpoint",
        id: "cp-jet-1",
        prompt: "Tek şaftlı eksenel bir turbojette Toplam Basınç, Sıcaklık ve Eksenel Hız sırasıyla hangi bileşenlerde maksimuma ulaşır?",
        options: [
          "Kompresör çıkışı — Yanma odası — Egzoz lülesi çıkışı",
          "Giriş — Türbin — Kompresör",
          "Yanma odası — Egzoz lülesi — Türbin",
          "Türbin — Kompresör — Yanma odası"
        ],
        correctIndex: 0,
        explanation:
          "Kompresör basıncı, yanma odası sıcaklığı, egzoz lülesi ise eksenel çıkış hızını zirveye taşır."
      }
    ]
  },
  {
    id: "gas-turbine-family",
    number: "7.3",
    shortTitle: "Gaz Türbinli Aile",
    title: "Gaz Türbinli Aile: Turbofan, Turboprop, Propfan, Turboshaft",
    englishTitle: "Turbojet, Turbofan, Turboprop, Propfan & Turboshaft",
    summary:
      "Baypas Oranı (BPR), çift şaftlı (LP/HP) turbofan mimarisi, açık pervanenin düşük-hız verimi ve helikopter turboshaft farkı.",
    whyLearn:
      "Uçuş hızı değiştikçe optimum motor değişir: Mach 0.45 kargo uçağında turboprop, Mach 0.82 yolcu uçağında yüksek baypaslı turbofan, helikopterde turboshaft seçilmesinin fiziksel sebebini burada kavrıyoruz.",
    examFocus: [
      "Modern ticari turbofanlarda BPR = 5:1 – 12:1 ve soğuk fanın itki payı %70–%85.",
      "Turbofan neden aynı itkideki turbojetten hem daha verimli hem daha sessizdir?",
      "Turboprop itki payı (%80–%90 pervane) ve Propfan (unducted fan) farkı.",
      "Propeller (yalnızca thrust) vs. Rotor (lift + propulsion + control) farkı."
    ],
    terms: [
      { term: "Bypass Ratio (BPR)", meaning: "Çekirdeği baypas eden soğuk hava debisinin çekirdek debisine oranı." },
      { term: "2-Spool Architecture", meaning: "LP şaftın (Fan+LPC↔LPT) ve HP şaftın (HPC↔HPT) eşmerkezli bağımsız dönmesi." },
      { term: "Unducted Fan (Propfan)", meaning: "Kaportasız (shroud yok), genellikle arkada zıt yönlü dönen açık kanatlı hibrit motor." }
    ],
    blocks: [
      {
        type: "formula",
        label: "Baypas Oranı (Bypass Ratio — BPR)",
        latex: "\\mathrm{BPR} = \\frac{\\dot{m}_{\\text{bypass}}}{\\dot{m}_{\\text{core}}}",
        intuition:
          "Modern ticari turbofanlarda BPR 5:1 ile 12:1 arasındadır. Büyük soğuk hava kütlesi ılımlı hızla itildiği için toplam itkinin %70–%85'i sessiz ve az yakıtla üretilir.",
        variables: [
          { symbol: "\\dot{m}_{\\text{bypass}}", meaning: "Çekirdek dışından geçen soğuk hava debisi", unit: "kg/s" },
          { symbol: "\\dot{m}_{\\text{core}}", meaning: "Yanma odasından geçen sıcak çekirdek debisi", unit: "kg/s" }
        ]
      },
      {
        type: "compare",
        title: "Gaz Türbinli Motor Mimarileri Karşılaştırması",
        columns: ["Motor Tipi", "Ana İtki Kaynağı", "İdeal Hız Rejimi", "Tipik Kullanım"],
        rows: [
          ["Turbojet", "%100 sıcak çekirdek egzozu", "Yüksek süpersonik", "Eski/özel süpersonik jetler"],
          ["Turbofan (High-BPR)", "%70–%85 soğuk baypas fanı", "Yüksek ses altı (M 0.75–0.85)", "Ticari yolcu uçakları (A350, B787)"],
          ["Turboprop", "%80–%90 açık pervane (dişli kutulu)", "Düşük–orta hız (M 0.4–0.6)", "Bölgesel & kargo (C-130, ATR 72)"],
          ["Propfan", "Kaportasız zıt yönlü açık kanatlar", "Orta–yüksek ses altı", "Yüksek verimli yeni nesil konseptler"],
          ["Turboshaft", "Şaft + dişli kutusu → Helikopter rotoru", "Hover + düşük hız", "Helikopterler (T129 ATAK, Black Hawk)"]
        ]
      },
      {
        type: "callout",
        tone: "info",
        title: "Temel Ayrım: Pervane (Propeller) vs. Rotor",
        body: "**Pervane** yalnızca ileri yönlü **itki (thrust)** üretir; uçağı sabit kanatlar taşır. **Rotor** ise helikopterde hem **dikey taşıma (lift / hover)**, hem **ileri itki** hem de **uçuş kontrolünü** birlikte sağlar."
      },
      {
        type: "diagram3d",
        preset: {
          engine: "turbofan",
          title: "3D Yüksek Baypaslı Turbofan (Soğuk + Sıcak Akış)",
          caption: "Baypas Oranı (BPR) kaydırıcısını 5:1'den 12:1'e çıkararak fan çapının ve soğuk itki payının büyümesini gözlemle.",
          experimentPrompt: "BPR'yi 5:1'den 12:1'e çek: Fan çapı, soğuk itki yüzdesi ve akustik profil nasıl değişiyor?",
          cutaway: true,
          bypassRatio: 9
        }
      },
      {
        type: "checkpoint",
        id: "cp-turbofan-1",
        prompt: "Yüksek baypaslı modern bir ticari turbofanda toplam net itkinin yaklaşık ne kadarı soğuk baypas fanı tarafından üretilir?",
        options: ["%10 – %20", "%35 – %45", "%70 – %85", "%100"],
        correctIndex: 2,
        explanation:
          "Yüksek baypaslı turbofanlarda havanın büyük bölümü soğuk baypas kanalından geçer ve toplam net itkinin %70–%85'ini üretir."
      }
    ]
  },
  {
    id: "ramjet-scramjet-rocket",
    number: "7.4",
    shortTitle: "Ramjet, Scramjet & Roket",
    title: "Döner Parçasız ve Atmosfer Dışı İtki: Ramjet, Scramjet, Roket",
    englishTitle: "Ramjet, Scramjet & Rocket Engines",
    summary:
      "Kompresörsüz–türbinsiz ram sıkıştırma, süpersonik yanmalı scramjet ve oksitleyicisini kendi taşıyan uzay roketleri.",
    whyLearn:
      "Mach 3'ün üzerinde dönen kompresör ve türbin kanatları aşırı sıcaklık ve şok yükü altında dayanımını kaybeder; uzayda ise atmosferik oksijen hiç yoktur. Bu iki fiziksel sınırı Ramjet/Scramjet ve Roketler aşar.",
    examFocus: [
      "Ramjet'te döner parça (kompresör/türbin) yoktur; durgun halden tek başına kalkamaz (booster gerekir).",
      "Ramjet (yanma ses altı M < 1) vs. Scramjet (yanma süpersonik M > 1, hipersonik hızlar).",
      "Jet (air-breathing) vs. Roket (yakıt + oksitleyici birlikte → vakumda çalışır).",
      "3 roket yakıt tipi: Sıvı, Katı (uçtan / dairesel delikli / yıldız kesitli grain) ve Hibrit."
    ],
    terms: [
      { term: "Ram Compression", meaning: "Yüksek ileri uçuş hızıyla giriş difüzöründe döner parçasız basınç artışı." },
      { term: "Scramjet", meaning: "Supersonic Combustion Ramjet — yanmanın ses üstü akışta sürdüğü hipersonik motor." },
      { term: "De Laval Nozzle", meaning: "Daralan–genişleyen lüle: boğazda (A*) Mach 1'e ulaşıp genişleyen kısımda süpersonik hızlanır." }
    ],
    blocks: [
      {
        type: "concept",
        title: "Ramjet ve Scramjet: Döner Parçasız Süpersonik İtki",
        paragraphs: [
          "**Ramjet** motorunda kompresör ve türbin tamamen kaldırılmıştır. Yüksek ileri hızdaki hava (1–2) giriş difüzöründe yavaşlayıp sıkışır, (2–3) alev tutucularda (flame holder) ses altı akışta yakılır ve (3–4) lüleden atılır. Durgun halden kalkamadığı için roket güçlendiriciye ihtiyaç duyar (*Leduc 010* saf ramjet, *Nord 1500* turbojet+ramjet; günümüzde süpersonik füzeler).",
          "**Scramjet** ise hipersonik ($M > 5$) hızlarda akışı ses altına indirmeden doğrudan **süpersonik akış içinde yakar**; aksi halde aşırı yavaşlatma yapısal sıcaklığı ve şok kayıplarını katlanılmaz seviyeye çıkarır."
        ]
      },
      {
        type: "steps",
        title: "Roket Yakıt (Propellant) Tipleri",
        items: [
          {
            badge: "Sıvı",
            title: "Liquid Propellant",
            detail: "Yakıt ve oksitleyici ayrı tanklardadır; pompalarla yanma odasına basılır. İtki kısılabilir ve kapatılıp yeniden ateşlenebilir."
          },
          {
            badge: "Katı",
            title: "Solid Propellant (Grain)",
            detail: "Önceden karıştırılmış katı dolgu. İtki–zaman eğrisi iç yanma geometrisine (uçtan yanmalı, dairesel delikli, yıldız kesitli) göre tasarlanır."
          },
          {
            badge: "Hibrit",
            title: "Hybrid Propellant",
            detail: "Katı yakıt çekirdeği + sıvı veya gaz oksitleyici. Vana kontrolüyle güvenli kısma/durdurma olanağı sunar."
          }
        ]
      },
      {
        type: "diagram3d",
        preset: {
          engine: "rocket",
          title: "3D Roket Motoru (Oksitleyici + Yakıt + De Laval Lüle)",
          caption: "Patlatılmış görünüm (Exploded) kaydırıcısıyla tanklar, yanma odası, boğaz (A*) ve çan lüleyi ayırıp incele.",
          experimentPrompt: "Patlatılmış görünümü %80'e çek ve gazı artır: Hava girişi (intake) olmadan yanma odasının nasıl beslendiğine dikkat et.",
          cutaway: true
        }
      },
      {
        type: "checkpoint",
        id: "cp-ramjet-1",
        prompt: "Ramjet ile Roket motoru arasındaki en temel operasyonel fark nedir?",
        options: [
          "Ramjet atmosferden oksijen alır (air-breathing), roket ise oksitleyicisini kendi taşır ve vakumda çalışabilir.",
          "Roket motorlarında eksenel kompresör bulunur, ramjet'te bulunmaz.",
          "Ramjet durgun halden tek başına kalkabilir, roket kalkamaz.",
          "Roket motorları yalnızca ses altı hızlarda çalışır."
        ],
        correctIndex: 0,
        explanation:
          "Ramjet dahil tüm jet motorları yanma için atmosferik oksijene muhtaçtır. Roketler oksitleyicisini gövdesinde taşıdığından atmosfer dışında ve uzay vakumunda çalışır."
      }
    ]
  },
  {
    id: "performance-acoustics",
    number: "7.5",
    shortTitle: "Reverser, AB & Gürültü",
    title: "Thrust Reversers, Afterburners ve Gürültü Bastırma",
    englishTitle: "Thrust Reversers, Afterburners & Noise Suppression",
    summary:
      "İnişte itki tersleme mekanizmaları, savaş uçaklarında türbin sonrası art yakma ve chevron + akustik astarla gürültü azaltma.",
    whyLearn:
      "Motor yalnızca seyir itkisi üretmez: inişte pistte durmaya yardım eder (Thrust Reverser), savaşta saniyeler içinde tırmanış patlaması verir (Afterburner) ve havalimanı çevre kurallarına uymak için gürültüyü bastırır.",
    examFocus: [
      "3 Thrust Reverser mekanizması: Clamshell (sıcak), Target/Bucket (lüle arkası), Cold Stream / Cascade (baypas).",
      "Afterburner neden türbinden sonra yer alır ve neden değişken alanlı lüle zorunludur?",
      "Jet gürültüsünün baskın kaynağı (egzoz–ortam kayma türbülansı / shearing action) ve 3 çözüm: Yüksek BPR, Chevron lüle, Akustik Liner (3 katman)."
    ],
    terms: [
      { term: "Cold Stream Cascade", meaning: "Turbofan baypas havasını blocker door ve kaskad kanatçıklarla öne yönlendiren tersleyici." },
      { term: "Afterburner (Reheat)", meaning: "Türbin sonrası yanmamış oksijene ek yakıt püskürterek geçici aşırı itki üreten sistem." },
      { term: "Acoustic Liner", meaning: "Delikli ön yüzey + bal peteği (honeycomb) + kapalı arka levhadan oluşan ses emici kaporta astarı." }
    ],
    blocks: [
      {
        type: "compare",
        title: "3 İtki Tersleyici (Thrust Reverser) Mekanizması",
        columns: ["Tip", "Yönlendirilen Akış", "Çalışma Prensibi"],
        rows: [
          ["Clamshell Doors", "Sıcak egzoz akışı", "İç kanaldaki kapaklar kapanır, sıcak gazı yan/ön yönlendiricilerden dışarı atar."],
          ["Target / Bucket Doors", "Sıcak + karışık egzoz", "Lüle arkasındaki iki kapak hidrolikle egzoz yoluna katlanarak akışı öne saptırır."],
          ["Cold Stream (Cascade)", "Soğuk baypas akışı", "Kaporta geriye kayar; blocker door soğuk akışı kaskad kanatçıklarından öne fırlatır."]
        ]
      },
      {
        type: "concept",
        title: "Art Yakıcı (Afterburner) ve Gürültü Bastırma",
        paragraphs: [
          "Savaş uçaklarında (örn. **TUSAŞ KAAN**, F-16, MiG-29) daha büyük ve ağır bir motor takmak yerine **türbin ile değişken lüle arasına** ek yakıt püskürtülür. Egzozdaki yanmamış oksijen yanarak gaz sıcaklığını ve çıkış hızını sıçratır; 50.000 ft tırmanış süresi dramatik biçimde kısalır, ancak yüksek yakıt tüketimi nedeniyle yalnızca kısa süreler kullanılır.",
          "Motor gürültüsünün ana kaynağı yüksek hızlı egzoz jeti ile durgun hava arasındaki **kayma hareketidir (shearing action, 10D–30D)**. Bunu bastırmak için (1) **Yüksek BPR** ile çıkış hızı düşürülür, (2) **Chevron (testere dişli) lüleler** ile sıcak–soğuk karışım hızlandırılır, (3) Kaporta içine **Akustik Astar (Perforated Facesheet + Honeycomb + Solid Backing Sheet)** döşenir."
        ]
      },
      {
        type: "diagram3d",
        preset: {
          engine: "turbojet",
          title: "3D Canlı Art Yakıcı + Değişken Lüle + Şok Elmasları",
          caption: "'Afterburner' düğmesini aç/kapat yaparak değişken lüle yapraklarının genişlemesini ve şok elmaslarını incele.",
          experimentPrompt: "Afterburner'ı açtığında değişken lüle yaprakları neden dışa doğru açılıyor? Egzoz sıcaklığındaki sıçramayı telemetriden izle.",
          cutaway: false,
          afterburner: true
        }
      },
      {
        type: "checkpoint",
        id: "cp-ab-1",
        prompt: "Art yakıcı (Afterburner) açıldığında egzoz lülesinin kesit alanı neden mekanik olarak genişletilir?",
        options: [
          "Ek yanmayla aşırı ısınan ve genleşen gazın motorda geri basınç (kompresör stall'ı) yaratmadan hızla çıkabilmesi için.",
          "Kompresörü tamamen durdurmak için.",
          "Yakıt tüketimini yarıya indirmek için.",
          "Motor gürültüsünü sıfırlamak için."
        ],
        correctIndex: 0,
        explanation:
          "Ek yanma egzoz gazının sıcaklığını ve hacmini aniden artırır. Değişken lüle açılmazsa akış boğulur ve kompresör stall'ı yaşanır."
      }
    ]
  },
  {
    id: "vtol-stol-placement",
    number: "7.6",
    shortTitle: "VTOL / STOL & Yerleşim",
    title: "VTOL / STOL, Pervane Aerodinamiği ve Motor Yerleşimi",
    englishTitle: "VTOL / STOL, Propellers & Engine Locations",
    summary:
      "4 VTOL yöntemi, Ağırlık Merkezi (C.G.) denge zorunluluğu, 5 vektörel lüle tipi, burulmuş pervane kanatları ve motor yerleşimi.",
    whyLearn:
      "Motoru tek başına tasarlamak yetmez — uçağa **nereye** ve **nasıl** yerleştirdiğin ağırlık merkezini, kabin gürültüsünü, bakımı, sürüklemeyi ve dikey iniş dengesini doğrudan belirler.",
    examFocus: [
      "C.G. Denge Kuralı: Dikey hover'da net itki vektörü Ağırlık Merkezinden (C.G.) geçmelidir.",
      "4 VTOL yöntemi ve 5 vektörel lüle tipi (Vectoring Flaps, Bucket, Rotating 3-Bearing, Ventral, Elbow).",
      "Pervane kanatları neden kökten uca burulmuştur (kök açısı yüksek, uç açısı düşük)?",
      "Tractor vs. Pusher pervane ve Podded vs. Buried motor yerleşimi ödünleşimleri."
    ],
    terms: [
      { term: "Center of Gravity (C.G.)", meaning: "Uçağın kütle merkezi; VTOL hover'da yunuslama momenti doğmaması için net itki buradan geçmelidir." },
      { term: "Blade Twist", meaning: "Pervane kanadında teğetsel hız ω·r arttıkça optimum hücum açısını korumak için kök→uç açı azalması." },
      { term: "Tractor vs. Pusher", meaning: "Pervanenin motor önünde (çekici) veya arkasında (itici) konumlanması." }
    ],
    blocks: [
      {
        type: "steps",
        title: "4 VTOL / STOL Güçlendirilmiş Taşıma Yöntemi",
        items: [
          {
            badge: "Yöntem 1",
            title: "Egzoz Yönlendirme (Thrust Vectoring)",
            detail: "Ana motor egzozu vektörel lülelerle aşağı çevrilir (örn. Harrier dörtlü dirsek / elbow lüleleri)."
          },
          {
            badge: "Yöntem 2",
            title: "Yalnızca Kaldırma Motorları (Lift-Only)",
            detail: "Seyir motoruna (L/C) ek olarak yalnızca dikey uçuşta çalışan ayrı dikey motorlar (L) kullanılır."
          },
          {
            badge: "Yöntem 3",
            title: "Uzak Kaldırma Sistemi (Remote Lift — F-35B)",
            detail: "Ana motor şaftı öndeki LiftFan'ı döndürür, arkada 3-bearing swivel lüle ve kanatlarda roll lüleleri C.G. dengesini kurar."
          },
          {
            badge: "Yöntem 4",
            title: "Dönen Motorlar / Rotorlar (Tiltrotor & eVTOL)",
            detail: "Motor kaportası veya rotorun tamamı 90° döner (V-22 Osprey Tiltrotor, Tilt Nacelle, eVTOL)."
          }
        ]
      },
      {
        type: "callout",
        tone: "warning",
        title: "Kritik Denge Kuralı ve 5 Vektörel Lüle Tipi",
        body: "Hover sırasında aerodinamik kuyruk/kanat yüzeyleri etkisizdir; toplam dikey kuvvet **tam C.G. üzerinden** geçmelidir. Beş vektörel lüle tipi: **Vectoring Flaps**, **Bucket (Clamshell)**, **Rotating (3-Bearing Swivel)**, **Ventral** ve **Elbow**."
      },
      {
        type: "diagram3d",
        preset: {
          engine: "vtol",
          title: "3D VTOL 3-Bearing Swivel Lüle + LiftFan + C.G. Vektörü",
          caption: "Vektör Açısı kaydırıcısını 0°'den 90°'ye çekerek seyirden dikey inişe geçişi ve ön LiftFan'ın devreye girişini izle.",
          experimentPrompt: "Açıyı 0°'den 90°'ye getir: Arka lüle aşağı dönerken öndeki LiftFan neden eşzamanlı hızlanıyor?",
          cutaway: false,
          vtolAngle: 90
        }
      },
      {
        type: "compare",
        title: "Pervane ve Motor Yerleşimi Ödünleşimleri",
        columns: ["Konfigürasyon", "Temel Avantajlar", "Ödünleşimler (Trade-offs)"],
        rows: [
          ["Tractor (Önde Pervane)", "Mükemmel motor soğutması, pervane temiz havada çalışır.", "Pervane akışı gövdede sürükleme ve kabin gürültüsü yaratabilir."],
          ["Pusher (Arkada Pervane)", "Gövde temiz havada uçar, kabin sessiz, pilot görüşü geniş.", "Soğutma zorlaşır, pervane gövde/kanat art izinde (wake) çalışır."],
          ["Podded (Kanat Altı / Kuyruk)", "Kolay bakım, düşük kabin gürültüsü, kanat eğilme yükünü azaltır.", "Yerden FOD/taş yutma riski, pod sürüklemesi, kanat etkileşimi."],
          ["Buried (Gövde/Kanat İçi)", "Düşük aerodinamik sürükleme ve düşük radar izi.", "Zor bakım erişimi, karmaşık giriş kanalları ve C.G. kısıtları."]
        ]
      },
      {
        type: "checkpoint",
        id: "cp-vtol-1",
        prompt: "F-35B gibi STOVL/VTOL uçaklarında arka döner lüleye ek olarak önde bir LiftFan bulunmasının temel fiziksel nedeni nedir?",
        options: [
          "Net dikey itki bileşkesinin uçağın Ağırlık Merkezinden (C.G.) geçmesini sağlayarak yunuslama (pitch) dengesini kurmak.",
          "Yalnızca süpersonik hızda art yakıcıyı soğutmak.",
          "Pist frenlerini devre dışı bırakmak.",
          "Pervane kanatlarının burulmasını ortadan kaldırmak."
        ],
        correctIndex: 0,
        explanation:
          "Arka lüle tek başına aşağı iterse uçağın burnunu aşağı bastırır. Öndeki LiftFan karşı kaldırma üreterek toplam kuvvetin C.G. üzerinden geçmesini sağlar."
      }
    ]
  }
];

export const ENGINES_QUESTIONS: AeroQuestion[] = [
  {
    id: "q-eng-01",
    sectionId: "classification-piston",
    questionType: "Karşılaştırma & Neden?",
    difficulty: "temel",
    prompt: "Aşağıdakilerden hangisi pistonlu (reciprocating) uçak motorlarının tipik dezavantajlarından biri DEĞİLDİR?",
    options: [
      "Ürettikleri itki kuvvetine göre ağır olmaları",
      "Yüksek gürültü ve mekanik titreşim üretmeleri",
      "Uçuş hızı arttıkça verimlerinin düşmesi",
      "Üretim ve yakıt maliyetlerinin jet motorlarından çok daha yüksek olması"
    ],
    correctIndex: 3,
    explanation:
      "Pistonlu motorların temel avantajları ucuz olmaları ve düşük hızlarda az yakıt tüketmeleridir; dezavantajları ağırlık, titreşim, gürültü ve yüksek hızda verim kaybıdır."
  },
  {
    id: "q-eng-01b",
    sectionId: "classification-piston",
    questionType: "Mekanizma & Tuzak",
    difficulty: "temel",
    prompt: "Dört zamanlı bir pistonlu motorun çalışma sırası aşağıdakilerden hangisidir?",
    options: [
      "Emme → Sıkıştırma → Yanma → Egzoz",
      "Sıkıştırma → Emme → Egzoz → Yanma",
      "Yanma → Emme → Sıkıştırma → Egzoz",
      "Emme → Yanma → Sıkıştırma → Egzoz"
    ],
    correctIndex: 0,
    explanation:
      "Dört zamanlı çevrim sırasıyla Emme (Intake), Sıkıştırma (Compression), Yanma/Güç (Combustion) ve Egzoz (Exhaust) stroklarından oluşur."
  },
  {
    id: "q-eng-02",
    sectionId: "jet-principles-components",
    questionType: "İstasyon Profili",
    difficulty: "temel",
    prompt: "Bir gaz türbinli jet motorunun 'Soğuk Bölge' (Cold Section) bileşenleri hangileridir?",
    options: [
      "Giriş (Intake) ve Kompresör (Compressor)",
      "Yanma Odası ve Türbin",
      "Türbin ve Egzoz Lülesi",
      "Kompresör ve Yanma Odası"
    ],
    correctIndex: 0,
    explanation:
      "Yanma odasından önceki bileşenler (Intake, Fan, Compressor) Soğuk Bölgeyi; Yanma Odası, Türbin ve Egzoz Lülesi ise Sıcak Bölgeyi oluşturur."
  },
  {
    id: "q-eng-03",
    sectionId: "jet-principles-components",
    questionType: "İstasyon Profili",
    difficulty: "sınav",
    prompt: "Tek şaftlı eksenel akışlı bir turbojette sırasıyla Toplam Basınç, Sıcaklık ve Eksenel Hız hangi istasyonlarda tepe (maksimum) değerine ulaşır?",
    options: [
      "Kompresör çıkışı — Yanma odası — Egzoz lülesi çıkışı",
      "Giriş — Türbin — Kompresör",
      "Yanma odası — Egzoz lülesi — Türbin",
      "Türbin — Kompresör — Yanma odası"
    ],
    correctIndex: 0,
    explanation:
      "Kompresör basıncı zirveye taşır, yanma odası sıcaklığı maksimuma (~2000 °C alev) çıkarır, egzoz lülesi ise eksenel çıkış hızını zirveye ulaştırır."
  },
  {
    id: "q-eng-04",
    sectionId: "jet-principles-components",
    questionType: "Karşılaştırma & Neden?",
    difficulty: "orta",
    prompt: "Aksiyal (axial) kompresör ile santrifüj (centrifugal) kompresör arasındaki temel akış farkı nedir?",
    options: [
      "Aksiyal kompresörde akış dönme eksenine paralel, santrifüj kompresörde dönme eksenine dik yönlendirilir.",
      "Aksiyal kompresörde yanma gerçekleşir, santrifüjde gerçekleşmez.",
      "Santrifüj kompresör yalnızca roket motorlarında kullanılır.",
      "Aksiyal kompresörün hareketli parçası yoktur."
    ],
    correctIndex: 0,
    explanation:
      "Aksiyal kompresörde hava dönme eksenine paralel ilerler; santrifüj kompresörde ise impeller merkezinden dışa doğru eksene dik yönlendirilir."
  },
  {
    id: "q-eng-05",
    sectionId: "gas-turbine-family",
    questionType: "Sayısal & Oran",
    difficulty: "temel",
    prompt: "Modern ticari yolcu uçaklarındaki yüksek baypaslı turbofan motorlarının tipik Baypas Oranı (BPR) aralığı nedir?",
    options: ["0.1:1 – 0.5:1", "1:1 – 2:1", "5:1 – 12:1", "50:1 – 100:1"],
    correctIndex: 2,
    explanation:
      "Modern yüksek baypaslı ticari turbofanlarda BPR 5:1 ile 12:1 aralığındadır; soğuk fan akışı toplam itkinin %70–%85'ini üretir."
  },
  {
    id: "q-eng-06",
    sectionId: "gas-turbine-family",
    questionType: "Karşılaştırma & Neden?",
    difficulty: "sınav",
    prompt: "Neden aynı itki kuvvetini üreten yüksek baypaslı bir turbofan, saf bir turbojetten hem daha verimli hem de daha sessizdir?",
    options: [
      "Çok daha büyük bir hava kütlesini daha düşük çıkış hızıyla hızlandırdığı için kinetik enerji kaybı ve jet kayma gürültüsü azalır.",
      "Yanma odası kullanmadığı için hiç yakıt tüketmez.",
      "Türbini olmadığı için mekanik sürtünme sıfırdır.",
      "Sadece süpersonik hızlarda çalıştığı için ses dalgaları geride kalır."
    ],
    correctIndex: 0,
    explanation:
      "İtki F = ṁ(Ve − V0) kütlesel debiyle doğrusal, ancak boşa giden kinetik enerji ve jet kayma gürültüsü hızın yüksek kuvvetleriyle artar. Büyük kütleyi ılımlı hızlandırmak verimi yükseltir ve sesi düşürür."
  },
  {
    id: "q-eng-07",
    sectionId: "gas-turbine-family",
    questionType: "Görev–Motor Seçimi",
    difficulty: "orta",
    prompt: "Mach 0.45–0.55 seyir hızında görev yapacak kısa pist kabiliyetli bir bölgesel kargo uçağı için en verimli motor mimarisi hangisidir?",
    options: ["Turboprop", "Ramjet", "Art yakıcılı Turbojet", "Sıvı yakıtlı Roket"],
    correctIndex: 0,
    explanation:
      "Turboprop motorlar itkinin %80–%90'ını açık pervaneden üreterek düşük–orta hava hızlarında (Mach 0.4–0.6) en yüksek itki verimini sunar."
  },
  {
    id: "q-eng-08",
    sectionId: "gas-turbine-family",
    questionType: "Mekanizma & Tuzak",
    difficulty: "orta",
    prompt: "Sabit kanatlı uçaktaki pervane (propeller) ile helikopterdeki rotor arasındaki temel fark nedir?",
    options: [
      "Pervane yalnızca ileri itki (thrust) üretir; rotor ise dikey taşıma (lift/hover), ileri itki ve uçuş kontrolünü birlikte sağlar.",
      "Pervane türbinle dönemez, rotor yalnızca pistonlu motorla döner.",
      "Rotor yalnızca ileri itki üretir, taşımayı helikopter gövdesi yapar.",
      "İkisi mekanik ve aerodinamik olarak tamamen aynı görevi görür."
    ],
    correctIndex: 0,
    explanation:
      "Helikopterde kanat olmadığı için rotor hem taşımayı (hover/tırmanış), hem ileri itkiyi hem de yönlendirme/kontrolü üstlenir."
  },
  {
    id: "q-eng-09",
    sectionId: "ramjet-scramjet-rocket",
    questionType: "Karşılaştırma & Neden?",
    difficulty: "sınav",
    prompt: "Ramjet ile Scramjet arasındaki temel aerodinamik fark nedir?",
    options: [
      "Ramjet'te yanma odasındaki akış ses altına (M < 1) yavaşlatılırken, Scramjet'te yanma süpersonik akış (M > 1) içinde gerçekleşir.",
      "Scramjet'te eksenel kompresör bulunur, Ramjet'te bulunmaz.",
      "Ramjet oksitleyici taşır, Scramjet taşımaz.",
      "Scramjet yalnızca ses altı yolcu uçakları için tasarlanmıştır."
    ],
    correctIndex: 0,
    explanation:
      "Scramjet (Supersonic Combustion Ramjet), hipersonik hızlarda akışı ses altına indirmeden yakarak aşırı sıcaklık ve şok kayıplarını önler."
  },
  {
    id: "q-eng-10",
    sectionId: "ramjet-scramjet-rocket",
    questionType: "Görev–Motor Seçimi",
    difficulty: "temel",
    prompt: "Atmosfer dışında (uzay vakumunda) yörünge manevrası yapacak bir araçta neden hiçbir jet motoru (ramjet/turbojet) kullanılamaz?",
    options: [
      "Jet motorları hava soluyan (air-breathing) sistemlerdir; oksijen olmadan yanma gerçekleşmez. Roketler ise oksitleyicisini kendi taşır.",
      "Uzayda Newton'un 3. yasası geçersizdir.",
      "Jet motorları yerçekimi olmadan dönemez.",
      "Uzayda yalnızca turboprop motorlar çalışır."
    ],
    correctIndex: 0,
    explanation:
      "Jet motorları yakıtı yakmak için atmosferik oksijene ihtiyaç duyar; roket motorları ise hem yakıtı hem oksitleyiciyi gövdesinde taşıdığından vakumda çalışır."
  },
  {
    id: "q-eng-11",
    sectionId: "performance-acoustics",
    questionType: "Mekanizma & Tuzak",
    difficulty: "orta",
    prompt: "Yüksek baypaslı modern ticari turbofan motorlarında en yaygın kullanılan itki tersleyici (thrust reverser) mekanizması hangisidir?",
    options: [
      "Cold Stream / Cascade Reverser (Soğuk baypas akışı yönlendirici)",
      "Art yakıcı lülesi (Afterburner)",
      "Katı yakıtlı fren roketi",
      "Santrifüj kompresör ters çevirici"
    ],
    correctIndex: 0,
    explanation:
      "Yüksek baypaslı turbofanlarda itkinin %70–%85'i soğuk baypastan geldiği için, blocker door + kaskad kanatçıklarıyla soğuk akışı öne çevirmek en verimli ve termal açıdan güvenli yöntemdir."
  },
  {
    id: "q-eng-12",
    sectionId: "performance-acoustics",
    questionType: "Mekanizma & Tuzak",
    difficulty: "temel",
    prompt: "Art yakıcı (Afterburner / Reheat) sisteminde ek yakıt motorun hangi bölgesine püskürtülür?",
    options: [
      "Türbin çıkışı ile değişken egzoz lülesi arasına",
      "Giriş ile fan arasına",
      "Kompresör kademelerinin ortasına",
      "Yalnızca yakıt tankının içine"
    ],
    correctIndex: 0,
    explanation:
      "Türbin kanatları aşırı sıcaklığa dayanamayacağı için art yakıcı yanması daima türbinden sonra, değişken egzoz lülesinden hemen önce gerçekleşir."
  },
  {
    id: "q-eng-13",
    sectionId: "performance-acoustics",
    questionType: "Sayısal & Oran",
    difficulty: "orta",
    prompt: "Kaporta içi sesi sönümleyen Akustik Astar (Acoustic Liner) hangi üç temel katmandan oluşur?",
    options: [
      "Delikli ön yüzey (Perforated Facesheet) + Bal peteği (Honeycomb) + Kapalı arka levha (Solid Backing)",
      "Alev tutucu + Türbin kanadı + Chevron diş",
      "Kompresör diski + Yakıt enjektörü + Egzoz konisi",
      "Üç katmanlı saf titanyum plaka"
    ],
    correctIndex: 0,
    explanation:
      "Ses dalgaları delikli yüzeyden girer, bal peteği hücrelerinde Helmholtz rezonatörü gibi sönümlenir ve kapalı arka levhadan yansıyarak yıkıcı girişimle bastırılır."
  },
  {
    id: "q-eng-14",
    sectionId: "vtol-stol-placement",
    questionType: "Mekanizma & Tuzak",
    difficulty: "sınav",
    prompt: "Pervane (propeller) kanatları neden kökten uca doğru burulmuş (twisted) bir açı dağılımına sahiptir?",
    options: [
      "Kanat ucu kökten çok daha yüksek teğetsel hızla (ω·r) döndüğünden, tüm kanat boyunca optimum hücum açısını korumak için kök açısı büyük, uç açısı küçük yapılır.",
      "Yalnızca estetik görünüm ve radar gizliliği için.",
      "Kanat ucunun daha erken stall'a girmesi için.",
      "Pervanenin ters yönde de çalışabilmesi için."
    ],
    correctIndex: 0,
    explanation:
      "Dönen pervanede teğetsel hız yarıçapla artar; bileşke akış açısı uçta daha yatık olduğundan verimli hücum açısını korumak için pitch açısı kökten uca azaltılır."
  },
  {
    id: "q-eng-15",
    sectionId: "vtol-stol-placement",
    questionType: "Karşılaştırma & Neden?",
    difficulty: "orta",
    prompt: "İtici (Pusher) pervane konfigürasyonunun Çekici (Tractor) konfigürasyona kıyasla temel avantaj ve dezavantajı nedir?",
    options: [
      "Avantaj: Gövde temiz havada uçar, kabin sessiz ve görüş geniştir. Dezavantaj: Motor soğutması zorlaşır ve pervane gövde art izinde çalışır.",
      "Avantaj: Motor soğutması çok daha kolaydır. Dezavantaj: Pilot görüşü tamamen kapanır.",
      "Avantaj: Süpersonik uçuş sağlar. Dezavantaj: Yalnızca uzayda çalışır.",
      "İki yerleşim arasında aerodinamik veya termal hiçbir fark yoktur."
    ],
    correctIndex: 0,
    explanation:
      "Pusher yerleşimde gövde bozulmamış temiz havada ilerlediği için sürtünme ve kabin gürültüsü düşer; ancak motor önden doğrudan hava alamadığı için soğutma zorlaşır."
  }
];
