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
  pressureLevel: number; // 0..100 visual bar
  temperatureLevel: number; // 0..100 visual bar
  velocityLevel: number; // 0..100 visual bar
  description: string;
}

export const TURBOJET_STATIONS: StationProfileInfo[] = [
  {
    id: "intake",
    label: "Giriş (Intake)",
    english: "Air Intake / Diffuser",
    zone: "Soğuk Bölge",
    pressureTrend: "Hafif artış (Ram etkisi)",
    temperatureTrend: "Ortam sıcaklığı (~15 °C)",
    velocityTrend: "Yavaşlatılır, düzgünleştirilir",
    pressureLevel: 18,
    temperatureLevel: 12,
    velocityLevel: 28,
    description:
      "Hava akışını dış ortamdan minimum kayıpla toplar, kompresöre kararlı ve homojen basınçla iletir."
  },
  {
    id: "fan",
    label: "Fan (Turbofan)",
    english: "Bypass Fan",
    zone: "Soğuk Bölge",
    pressureTrend: "Orta artış (1.4–1.8×)",
    temperatureTrend: "Düşük artış (~50 °C)",
    velocityTrend: "Geniş kütle, ılımlı hız",
    pressureLevel: 34,
    temperatureLevel: 18,
    velocityLevel: 44,
    description:
      "Yüksek baypaslı turbofanlarda havanın büyük kısmını çekirdeğin dışından geçirerek toplam itkinin %70–%85'ini sessiz ve verimli şekilde üretir."
  },
  {
    id: "compressor",
    label: "Kompresör",
    english: "Axial / Centrifugal Compressor",
    zone: "Soğuk Bölge",
    pressureTrend: "Keskin yükseliş (Tepe basınç)",
    temperatureTrend: "Sıkıştırmayla artış (~450–600 °C)",
    velocityTrend: "Sabit/kontrollü eksenel hız",
    pressureLevel: 96,
    temperatureLevel: 48,
    velocityLevel: 38,
    description:
      "Dönen rotor ve sabit stator kademeleriyle havayı sıkıştırır. Eksensel (axial) tipte akış mile paralel, santrifüj (centrifugal) tipte mile dik yönlendirilir."
  },
  {
    id: "combustor",
    label: "Yanma Odası",
    english: "Combustion Chamber",
    zone: "Sıcak Bölge",
    pressureTrend: "Sabite yakın (hafif kayıp)",
    temperatureTrend: "Maksimum (~2000 °C alev)",
    velocityTrend: "Düşük hız (alev sönmemesi için)",
    pressureLevel: 90,
    temperatureLevel: 100,
    velocityLevel: 34,
    description:
      "Sıkıştırılmış havaya yakıt püskürtülür ve sürekli yanma gerçekleşir. Birincil, ikincil ve seyreltme delikleri gazı türbinin dayanabileceği sıcaklığa (~1200–1500 °C) dengeler."
  },
  {
    id: "turbine",
    label: "Türbin",
    english: "HP / LP Turbine",
    zone: "Sıcak Bölge",
    pressureTrend: "Keskin düşüş (iş çekilir)",
    temperatureTrend: "Genleşmeyle düşüş (~850 °C)",
    velocityTrend: "Nozzle kılavuz kanatlarında artış",
    pressureLevel: 46,
    temperatureLevel: 68,
    velocityLevel: 62,
    description:
      "Sıcak gazdan mekanik enerji çekerek ortak şaft üzerinden kompresörü (ve turbofanda fanı) döndürür. İç soğutma kanallarıyla yüksek ısıya dayanır."
  },
  {
    id: "nozzle",
    label: "Egzoz / Lüle",
    english: "Exhaust / Propelling Nozzle",
    zone: "Sıcak Bölge",
    pressureTrend: "Ortam basıncına genleşir",
    temperatureTrend: "Yüksek (~600 °C)",
    velocityTrend: "Keskin tepe (yüksek jet hızı)",
    pressureLevel: 16,
    temperatureLevel: 54,
    velocityLevel: 98,
    description:
      "Kalan basınç enerjisini kinetik enerjiye çevirir. Gazı yüksek hızla geriye atarak Newton'un 3. yasası gereği ileri yönlü itki (thrust) oluşturur."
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
    category: "Ticari & Modern Jet",
    speedRegime: "Yüksek Ses Altı (Mach 0.75–0.85)",
    thrustSource: "%70–%85 Soğuk Baypas Fanı",
    summary:
      "Çift şaftlı (LP/HP) mimari. Geniş kanallı fan devasa hava kütlesini ılımlı hızda iterek yüksek verim ve düşük gürültü sağlar."
  },
  {
    id: "turbojet",
    name: "Turbojet + Art Yakıcı",
    shortLabel: "Turbojet + AB",
    category: "Süpersonik & Savaş Uçağı",
    speedRegime: "Ses Üstü (Mach 1.2–2.2+)",
    thrustSource: "%100 Sıcak Çekirdek Jet",
    summary:
      "Tüm hava çekirdekten geçer. Art yakıcı (afterburner) açıldığında türbin sonrası ek yakıt yakılır ve değişken lüle açılarak anlık yüksek itki üretilir."
  },
  {
    id: "turboprop",
    name: "Turboprop",
    shortLabel: "Turboprop",
    category: "Bölgesel & Kargo",
    speedRegime: "Düşük–Orta Hız (Mach 0.4–0.6)",
    thrustSource: "%80–%90 Açık Pervane",
    summary:
      "Gaz türbini çekirdeği bir redüksiyon dişli kutusu üzerinden kanat profiline (airfoil) sahip açık pervaneyi çevirir."
  },
  {
    id: "ramjet",
    name: "Ramjet / Scramjet",
    shortLabel: "Ramjet",
    category: "Süpersonik / Hipersonik Füze",
    speedRegime: "Mach 2.0–5.0+ (Scramjet > Mach 5)",
    thrustSource: "Döner Parçasız Ram Sıkıştırma",
    summary:
      "Kompresör ve türbin yoktur. İleri hızın oluşturduğu şok/ram etkisiyle hava sıkıştırılır; durgun halden kalkış için roket güçlendirici gerekir."
  },
  {
    id: "rocket",
    name: "Roket Motoru (De Laval)",
    shortLabel: "Roket",
    category: "Atmosfer Dışı / Uzay",
    speedRegime: "Yörünge & Uzay Vakumu",
    thrustSource: "Yakıt + Oksitleyici (Havasız)",
    summary:
      "Hava solumayan (non-air-breathing) itki sistemi. Yakıt ve oksitleyiciyi kendi taşır; daralan-genişleyen lüle ile vakumda dahi çalışır."
  },
  {
    id: "vtol",
    name: "VTOL Döner Lüle (3-Bearing)",
    shortLabel: "VTOL",
    category: "Dikey İniş/Kalkış (F-35B)",
    speedRegime: "Hover (0 kt) → Seyir",
    thrustSource: "Vektörel Lüle + LiftFan",
    summary:
      "Arka lüle 0° ile 90° arasında dönerek itkiyi dikeye çevirir; ağırlık merkezi (C.G.) dengesi için ön tarafta şaft tahrikli LiftFan çalışır."
  }
];

export const ENGINES_SECTIONS: AeroSection[] = [
  {
    id: "classification-piston",
    number: "7.1",
    title: "Motor Sınıflandırması ve Pistonlu Motorlar",
    englishTitle: "Engine Classification & Reciprocating Engines",
    slideRange: "Slayt 2–8",
    summary:
      "Uçak motorlarının iki ana ailesi (pistonlu vs. jet), dört zamanlı kesikli çevrim ve silindir yerleşim mimarileri.",
    keyTakeaways: [
      "Uçak motorları temel olarak Pistonlu (Reciprocating) ve Jet motorları olarak ikiye ayrılır.",
      "Pistonlu motorlarda enerji önce mekanik harekete (piston → krank mili → pervane) dönüşür; çevrim kesiklidir (intermittent).",
      "Düşük hızlarda ucuz ve az yakıt tüketirler; ancak yüksek hızlarda verimleri düşer, ağır ve titreşimlidirler."
    ],
    blocks: [
      {
        type: "text",
        paragraphs: [
          "Uçaklarda kullanılan itki sistemleri iki ana aileye ayrılır: **Pistonlu (Reciprocating) Motorlar** ve **Jet Motorları**. Pistonlu motorlar yakıt-hava karışımındaki kimyasal enerjiyi pistonun doğrusal kinetik enerjisine, krank mili aracılığıyla dönme hareketine ve son olarak pervaneye aktararak itki üretir.",
          "Pistonlu motorlar silindir yerleşimine göre beş klasik mimariye ayrılır: **Inline (Sıralı)**, **Horizontally Opposed (Karşılıklı Yatay / Boxer)**, **V-Type**, **Radial (Yıldız)** ve döner pistonlu **Wankel (Rotary)** motorlar."
        ]
      },
      {
        type: "steps",
        title: "Dört Zamanlı Güç Çevrimi (Four-Stroke Intermittent Cycle)",
        items: [
          {
            badge: "1. Emme",
            title: "Air / Fuel Intake",
            detail: "Emme supabı açılır, piston aşağı inerek silindire hava-yakıt karışımı çeker."
          },
          {
            badge: "2. Sıkıştırma",
            title: "Compression",
            detail: "Supaplar kapalıdır; piston yukarı çıkarken karışımın basıncı ve sıcaklığı artar."
          },
          {
            badge: "3. Yanma",
            title: "Combustion (Power Stroke)",
            detail: "Piston üst ölü noktaya (TDC) yaklaştığında buji ateşler; genleşen gaz pistonu aşağı iterek iş üretir."
          },
          {
            badge: "4. Egzoz",
            title: "Exhaust",
            detail: "Egzoz supabı açılır, piston yukarı çıkarak yanmış gazları silindirden dışarı atar."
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
          "Yakıt yalnızca her dört stroktan birinde (yanma strokunda) iş üretir.",
          "Pervane yalnızca kalkış sırasında döner.",
          "Hava akışı yalnızca yüksek irtifada kesilir.",
          "Krank mili her turda yön değiştirir."
        ],
        correctIndex: 0,
        explanation:
          "Dört zamanlı pistonlu motorlarda emme, sıkıştırma, yanma ve egzoz aynı silindir içinde sırayla gerçekleşir; yalnızca yanma (power) stroku net iş üretir. Jet motorlarında ise bu dört aşama ayrı bileşenlerde eşzamanlı ve sürekli (continuous) gerçekleşir."
      }
    ]
  },
  {
    id: "jet-principles-components",
    number: "7.2",
    title: "Jet İtki Prensibi ve 5 Temel Bileşen",
    englishTitle: "Jet Propulsion Principle & 5 Core Components",
    slideRange: "Slayt 9–18",
    summary:
      "Newton'un 3. yasası, soğuk/sıcak motor bölgeleri, aksiyal vs. santrifüj kompresör ve istasyon boyunca basınç–sıcaklık–hız profili.",
    keyTakeaways: [
      "Jet motoru yanma enerjisini doğrudan yüksek hızlı egzoz gazına aktarır (Newton'un 3. Yasası: Etki–Tepki).",
      "5 temel bileşen: Intake, Compressor (Soğuk Bölge) — Combustion Chamber, Turbine, Exhaust Nozzle (Sıcak Bölge).",
      "Basınç kompresör çıkışında, sıcaklık yanma odasında, eksenel hız ise egzoz lülesi çıkışında tepe yapar."
    ],
    blocks: [
      {
        type: "text",
        paragraphs: [
          "Jet motorlarında yanma enerjisi mekanik bir pistona değil, doğrudan **egzoz gazı akışına** aktarılır. Motor ön taraftan aldığı hava kütlesini hızlandırıp arkaya doğru püskürtür; **Newton'un 3. Hareket Yasası** gereği gazın geriye itilmesine eşit ve zıt yönde ileri bir **itki kuvveti (Thrust)** oluşur."
        ]
      },
      {
        type: "formula",
        label: "Temel Jet İtki Denklemi (Basınç Dengeli Lüle)",
        latex: "F = \\dot{m}\\,(V_e - V_0)",
        note: "Küçük bir hava kütlesini aşırı hızlandırmak (turbojet) yerine, büyük bir hava kütlesini daha ılımlı hızlandırmak (turbofan) aynı itkiyi daha yüksek verimle verir.",
        variables: [
          { symbol: "F", meaning: "Net itki kuvveti (Thrust)", unit: "N" },
          { symbol: "\\dot{m}", meaning: "Hava kütlesel debisi (Mass flow rate)", unit: "kg/s" },
          { symbol: "V_e", meaning: "Egzoz çıkış hızı (Exit velocity)", unit: "m/s" },
          { symbol: "V_0", meaning: "Uçuş / serbest akış hızı (Flight speed)", unit: "m/s" }
        ]
      },
      {
        type: "compare",
        title: "Aksiyal (Axial) vs. Santrifüj (Centrifugal) Kompresör",
        columns: ["Özellik", "Aksiyal Kompresör", "Santrifüj Kompresör"],
        rows: [
          ["Akış Yönü", "Dönme eksenine paralel (düz)", "Dönme eksenine dik (radyal dışa)"],
          ["Kademe Yapısı", "Çok sayıda rotor + stator diski", "Pervane çarkı (impeller) + difüzör"],
          ["Ön Kesit Alanı", "Dar ve aerodinamik (düşük sürükleme)", "Daha geniş çaplı"],
          ["Kullanım Alanı", "Büyük yolcu ve savaş uçakları", "Küçük jetler, helikopterler, APU"]
        ]
      },
      {
        type: "callout",
        tone: "accent",
        title: "Slayt 14 Sınav Notu: Tek Şaftlı Turbojette İstasyon Profili",
        body: "Kompresörde **Toplam Basınç** dik biçimde yükselir ve yanma odası girişinde zirveye ulaşır. **Sıcaklık** yanma odasında (~2000 °C alev) tepe yapar; seyreltme havası ve türbin genleşmesiyle düşer. **Eksenel Hız** ise kompresör ve yanma odasında kontrollü kalır, yalnızca egzoz lülesinde keskin biçimde sıçrar."
      },
      {
        type: "diagram3d",
        preset: {
          engine: "turbojet",
          title: "3D İnteraktif Kesit: 5 Temel Bileşen",
          caption: "Modeli sürükleyerek döndür; alttaki istasyon düğmelerine tıklayarak basınç, sıcaklık ve hız değişimini incele.",
          cutaway: true,
          highlightStation: "compressor"
        }
      },
      {
        type: "checkpoint",
        id: "cp-jet-1",
        prompt: "Aksiyal akışlı bir turbojet motorunda gazın eksenel hızı (Axial Velocity) hangi bileşende en keskin artışı yaparak tepe değerine ulaşır?",
        options: [
          "Giriş (Intake)",
          "Kompresör (Compressor)",
          "Yanma Odası (Combustion Chamber)",
          "Egzoz / İtki Lülesi (Exhaust / Propelling Nozzle)"
        ],
        correctIndex: 3,
        explanation:
          "Kompresör basınç üretir, yanma odası termal enerji ekler, türbin kompresörü çevirmek için iş çeker. Kalan basınç enerjisini doğrudan yüksek jet hızına çeviren bileşen egzoz lülesidir."
      }
    ]
  },
  {
    id: "turbojet-turbofan",
    number: "7.3",
    title: "Turbojet ve Turbofan Motorlar",
    englishTitle: "Turbojet & Turbofan Engines",
    slideRange: "Slayt 19–25",
    summary:
      "Sürekli çevrimli turbojetin yüksek hız avantajı, turbofanda Baypas Oranı (BPR) kavramı ve çift şaftlı (LP/HP) mimari.",
    keyTakeaways: [
      "Turbojette tüm hava çekirdekten geçer; yüksek hızlı jet çıkışı düşük uçuş hızlarında kinetik enerji kaybı (düşük itki verimi) yaratır.",
      "Turbofan, kompresör önüne yerleştirilen geniş kanallı fan ile büyük miktarda soğuk havayı çekirdeğin dışından (bypass) geçirir.",
      "Modern ticari turbofanlarda Baypas Oranı (BPR) 5:1 ile 12:1 arasındadır ve toplam itkinin %70–%85'ini soğuk fan akışı üretir."
    ],
    blocks: [
      {
        type: "text",
        paragraphs: [
          "**Turbojet**, en sade gaz türbinli jet motorudur; emilen havanın tamamı kompresör, yanma odası ve türbinden geçer. Çok yüksek egzoz hızı ürettiği için süpersonik uçuşlarda etkilidir, ancak ticari yolcu uçaklarının uçtuğu ses altı hızlarda verimsiz ve aşırı gürültülüdür.",
          "**Turbofan**, turbojet ile pervane kavramını tek gövdede birleştirir. Motorun önündeki geniş kanallı **fan**, havanın yalnızca küçük bir kısmını sıcak çekirdeğe gönderirken büyük çoğunluğunu çekirdeğin etrafındaki soğuk **baypas kanalından** geçirir. Genellikle **çift şaftlı (2-spool)** yapıda kurulur: Alçak Basınç (LP) şaftı Fan + LPC'yi LPT'ye, Yüksek Basınç (HP) şaftı ise HPC'yi HPT'ye bağlar."
        ]
      },
      {
        type: "formula",
        label: "Baypas Oranı (Bypass Ratio — BPR)",
        latex: "\\mathrm{BPR} = \\frac{\\dot{m}_{\\text{bypass}}}{\\dot{m}_{\\text{core}}}",
        note: "Modern yolcu uçaklarında BPR = 5:1 – 12:1 aralığındadır. Yüksek BPR daha düşük ortalama egzoz hızı, çok daha yüksek yakıt verimi ve belirgin gürültü azalması sağlar.",
        variables: [
          { symbol: "\\dot{m}_{\\text{bypass}}", meaning: "Çekirdeği baypas eden soğuk hava debisi", unit: "kg/s" },
          { symbol: "\\dot{m}_{\\text{core}}", meaning: "Yanma odasından geçen sıcak çekirdek debisi", unit: "kg/s" }
        ]
      },
      {
        type: "diagram3d",
        preset: {
          engine: "turbofan",
          title: "3D Yüksek Baypaslı Turbofan (Soğuk + Sıcak Akış)",
          caption: "Baypas Oranı (BPR) kaydırıcısını oynatarak fan çapının ve soğuk itki oranının nasıl değiştiğini gözlemle.",
          cutaway: true,
          bypassRatio: 9
        }
      },
      {
        type: "checkpoint",
        id: "cp-turbofan-1",
        prompt: "Yüksek baypaslı (High-Bypass) modern bir ticari turbofan motorunda toplam net itkinin yaklaşık ne kadarı soğuk baypas fanı tarafından üretilir?",
        options: ["%10 – %20", "%35 – %45", "%70 – %85", "%100"],
        correctIndex: 2,
        explanation:
          "Yüksek baypaslı turbofanlarda havanın büyük bölümü fandan geçerek soğuk kanaldan atılır ve toplam net itkinin %70 ile %85'ini üretir."
      }
    ]
  },
  {
    id: "turboprop-propfan-turboshaft",
    number: "7.4",
    title: "Turboprop, Propfan ve Turboshaft",
    englishTitle: "Turboprop, Propfan & Turboshaft Engines",
    slideRange: "Slayt 26–29, 33",
    summary:
      "Açık pervaneyle yüksek düşük-hız verimi, kanalsız propfan hibriti ve helikopterlerde kullanılan turboshaft mimarisi.",
    keyTakeaways: [
      "Turboprop motorlarda fan ve kaporta (shroud) yerine açık pervane kullanılır; itkinin %80–%90'ı pervaneden gelir.",
      "Propfan (Unducted Fan), turbofan ile turboprop arasında hibrit bir yapıdır; genellikle arkada zıt yönlü dönen açık kanatlara sahiptir.",
      "Turboshaft motorlarda türbin doğrudan pervaneye değil, şaft ve dişli kutusuyla helikopter rotoruna güç verir."
    ],
    blocks: [
      {
        type: "compare",
        title: "Gaz Türbinli Pervane / Rotor Ailesi Karşılaştırması",
        columns: ["Motor Tipi", "Güç Aktarımı", "İdeal Hız Rejimi", "Tipik Kullanım"],
        rows: [
          [
            "Turboprop",
            "Türbin → Redüksiyon dişli kutusu → Açık pervane (%80–%90 itki)",
            "Düşük ve orta hava hızları",
            "Bölgesel yolcu ve askeri kargo uçakları (C-130, ATR 72)"
          ],
          [
            "Propfan (Unducted Fan)",
            "Kaportasız (shroud yok) yüksek eğimli, sıkça zıt yönlü dönen pervaneler",
            "Orta–yüksek ses altı hızlar",
            "Yüksek verimli deneysel/yeni nesil ticari tasarımlar"
          ],
          [
            "Turboshaft",
            "Türbin → Şaft + Dişli kutusu → Ana & kuyruk rotoru",
            "Hover + düşük hızlar",
            "Helikopterler (Black Hawk, T129 ATAK)"
          ]
        ]
      },
      {
        type: "callout",
        tone: "info",
        title: "Pervane (Propeller) ile Rotor Arasındaki Temel Fark (Slayt 33)",
        body: "**Propeller (Pervane)** yalnızca ileri yönlü **itki (thrust)** üretir; taşıma kuvvetini (lift) uçağın sabit kanatları oluşturur. **Rotor** ise helikopterde hem dikey **taşıma (lift / hover)**, hem ileri yönlü **itki (propulsion)** hem de uçuş **kontrolünü** aynı anda sağlar."
      },
      {
        type: "diagram3d",
        preset: {
          engine: "turboprop",
          title: "3D Turboprop Mimarisi (Dişli Kutusu + 4 Palalı Pervane)",
          caption: "Gaz türbini çekirdeğinin yüksek devrini redüksiyon dişli kutusu üzerinden açık pervaneye aktarımını incele.",
          cutaway: true
        }
      }
    ]
  },
  {
    id: "ramjet-scramjet-rocket",
    number: "7.5",
    title: "Ramjet, Scramjet ve Roket Motorları",
    englishTitle: "Ramjet, Scramjet & Rocket Engines",
    slideRange: "Slayt 30–35",
    summary:
      "Döner parçasız ram sıkıştırma, süpersonik yanmalı scramjet ve atmosferden bağımsız uzay roket motorları.",
    keyTakeaways: [
      "Ramjet'te döner kompresör ve türbin yoktur; sıkıştırma tamamen uçağın/füzenin yüksek ileri hızıyla (ram etkisi) sağlanır.",
      "Ramjet durgun halden tek başına kalkamaz; ilk hızlanma için roket güçlendirici veya taşıyıcı uçak gerekir.",
      "Jet motorları hava solur (air-breathing); roketler hem yakıtı hem oksitleyiciyi kendileri taşıdıkları için uzay vakumunda çalışırlar."
    ],
    blocks: [
      {
        type: "text",
        paragraphs: [
          "**Ramjet** motorlarında kompresör ve türbin gibi tüm döner parçalar kaldırılmıştır. Akış sırasıyla (1–2) giriş difüzöründe yavaşlatılıp sıkıştırılır, (2–3) yakıt püskürtülüp alev tutucularda (flame holder) yakılır ve (3–4) egzoz lülesinde hızlandırılarak itki üretilir. Tarihsel olarak **Leduc 010** saf ramjet, **Nord 1500** ise turbojet + ramjet hibrit örnekleridir; günümüzde en çok süpersonik füze sistemlerinde seyir motoru olarak kullanılır.",
          "**Scramjet** (Supersonic Combustion Ramjet), ramjet'in aksine yanma odası içinde hava akışını ses altına ($M < 1$) düşürmeden **süpersonik** tutar; bu sayede **hipersonik** ($M > 5$) hızlara çıkabilir."
        ]
      },
      {
        type: "steps",
        title: "Roket Yakıt (Propellant) Tipleri (Slayt 35)",
        items: [
          {
            badge: "Sıvı (Liquid)",
            title: "Ayrı Yakıt ve Oksitleyici Tankları",
            detail: "Sıvı yakıt ve sıvı oksitleyici ayrı tanklarda depolanır, pompalarla yanma odasına basılır. Kısılabilir ve durdurulup yeniden ateşlenebilir."
          },
          {
            badge: "Katı (Solid)",
            title: "Önceden Karıştırılmış Katı Dolgu (Grain)",
            detail: "Yakıt ve oksitleyici katı blok halindedir. İtki profili iç yanma geometrisine (uçtan yanmalı, dairesel delikli, yıldız kesitli) göre belirlenir."
          },
          {
            badge: "Hibrit (Hybrid)",
            title: "Katı Yakıt + Sıvı/Gaz Oksitleyici",
            detail: "Sıvı ve katı roketlerin güvenli yönlerini birleştirir; oksitleyici vanasıyla itki kontrolü mümkündür."
          }
        ]
      },
      {
        type: "diagram3d",
        preset: {
          engine: "ramjet",
          title: "3D Ramjet (Döner Parçasız Süpersonik Akış)",
          caption: "Giriş konisinde sıkışan akışın alev tutucularda yanıp daralan-genişleyen lüleden çıkışını gözlemle.",
          cutaway: true
        }
      },
      {
        type: "diagram3d",
        preset: {
          engine: "rocket",
          title: "3D Roket Motoru (De Laval Daralan-Genişleyen Lüle)",
          caption: "Yakıt ve oksitleyici tankları, yanma odası, boğaz (throat A*) ve genişleyen çan lüleyi incele.",
          cutaway: true
        }
      },
      {
        type: "checkpoint",
        id: "cp-ramjet-1",
        prompt: "Ramjet motoru ile roket motoru arasındaki en temel operasyonel fark nedir?",
        options: [
          "Ramjet atmosferden oksijen alır (air-breathing), roket ise oksitleyicisini kendisi taşır ve vakumda çalışabilir.",
          "Roket motorlarında eksenel kompresör bulunur, ramjet'te bulunmaz.",
          "Ramjet durgun halden tek başına kalkabilir, roket kalkamaz.",
          "Roket motorları yalnızca ses altı hızlarda çalışır."
        ],
        correctIndex: 0,
        explanation:
          "Ramjet dahil tüm jet motorları yanma için atmosferik oksijene ihtiyaç duyar. Roketler hem yakıtı hem oksitleyiciyi gövdesinde taşıdığından atmosfer dışında ve uzay vakumunda çalışabilir."
      }
    ]
  },
  {
    id: "thrust-reversers",
    number: "7.6",
    title: "İtki Tersleyiciler (Thrust Reversers)",
    englishTitle: "Thrust Reversers",
    slideRange: "Slayt 36–38",
    summary:
      "İniş sırasında fren yükünü azaltmak için egzoz veya baypas akışını öne yönlendiren üç temel mekanizma.",
    keyTakeaways: [
      "Yüksek kütleli uçakların inişinde tekerlek frenleri tek başına tüm kinetik enerjiyi güvenle soğuramaz.",
      "İtki tersleyiciler akışı öne yönlendirerek frenleme kuvveti sağlar ve iniş mesafesini kısaltır.",
      "Üç ana mekanizma: Clamshell (Sıcak akış), Target/Bucket (Lüle arkası kapaklar) ve Cold Stream / Cascade (Baypas akışı)."
    ],
    blocks: [
      {
        type: "text",
        paragraphs: [
          "Modern yolcu ve kargo uçakları yüksek hız ve ağırlıkla piste temas ettiğinde, tekerlek frenleri (özellikle ıslak/buzlu pistlerde) uçağı kısa mesafede durdurmakta yetersiz kalabilir. **Thrust Reverser (İtki Tersleyici)** sistemleri, motor akışını öne doğru sapıtıp geriye yönlü yavaşlatma kuvveti üreterek frenlere yardımcı olur."
        ]
      },
      {
        type: "compare",
        title: "3 İtki Tersleyici Mekanizması (Slayt 38)",
        columns: ["Tip", "Yönlendirilen Akış", "Çalışma Prensibi"],
        rows: [
          [
            "Clamshell Doors",
            "Sıcak egzoz akışı",
            "İç kanaldaki kepçe kapaklar kapanır ve sıcak gazı yan/ön yönlendirici kanallardan dışarı atar."
          ],
          [
            "Target / Bucket Doors",
            "Sıcak + karışık egzoz",
            "Lüle arkasındaki iki büyük kapak hidrolik aktüatörle egzoz yoluna katlanarak akışı öne saptırır."
          ],
          [
            "Cold Stream (Cascade)",
            "Soğuk baypas akışı",
            "Yüksek baypaslı turbofanlarda kaporta geriye kayar, engelleyici kapaklar (blocker doors) soğuk akışı kaskad kanatçıklarından öne fırlatır."
          ]
        ]
      },
      {
        type: "diagram3d",
        preset: {
          engine: "turbofan",
          title: "3D Canlı İtki Tersleyici (Cold Stream Cascade)",
          caption: "Alttaki 'Thrust Reverser' anahtarını aç/kapat yaparak kaskad kapağının kaymasını ve soğuk akışın öne yönelmesini izle.",
          cutaway: false,
          reverser: true,
          bypassRatio: 8
        }
      }
    ]
  },
  {
    id: "afterburners",
    number: "7.7",
    title: "Art Yakıcılar (Afterburners / Reheat)",
    englishTitle: "Afterburners (Reheat)",
    slideRange: "Slayt 39–44",
    summary:
      "Savaş uçaklarında daha büyük ve ağır motor takmadan geçici aşırı itki sağlayan türbin sonrası ek yanma sistemi.",
    keyTakeaways: [
      "Savaş uçakları (örn. TUSAŞ KAAN, F-16, MiG-29) kalkış, tırmanış ve it dalaşında kısa süreli aşırı itkiye ihtiyaç duyar.",
      "Art yakıcı, türbin ile değişken lüle arasına ek yakıt püskürterek egzoz gazındaki yanmamış oksijeni yakar.",
      "Sıcaklık ve çıkış hızı artarak itkiyi büyük ölçüde yükseltir; ancak yakıt tüketimi de çok yüksek olduğundan yalnızca kısa süreler kullanılır."
    ],
    blocks: [
      {
        type: "text",
        paragraphs: [
          "Daha fazla itki elde etmenin en basit yolu daha büyük bir motor takmak gibi görünse de, bu durum uçağın **ağırlığını**, **gürültüsünü**, **aerodinamik sürüklemesini** ve seyir yakıt tüketimini kalıcı olarak artırır. Bunun yerine askeri jetlerde **Afterburner (Reheat)** sistemi kullanılır.",
          "Türbinden çıkan egzoz gazında hâlâ bol miktarda yanmamış oksijen bulunur. Art yakıcı bölmesinde bu gazın içine ek yakıt püskürtülüp yakılarak gaz sıcaklığı tekrar yükseltilir; eşzamanlı olarak **değişken alanlı lüle (variable nozzle)** açılarak yüksek hacimli sıcak gazın çok daha hızlı çıkması sağlanır. Slayt 42'deki tırmanış eğrisinde görüldüğü gibi, art yakıcı açıkken 50.000 ft irtifaya ulaşma süresi art yakıcısız uçuşa göre dramatik biçimde kısalır."
        ]
      },
      {
        type: "diagram3d",
        preset: {
          engine: "turbojet",
          title: "3D Art Yakıcı + Değişken Lüle + Şok Elmasları",
          caption: "'Afterburner' anahtarını aç/kapat yaparak değişken lüle yapraklarının genişlemesini ve şok elmaslı (shock diamond) alevi incele.",
          cutaway: false,
          afterburner: true
        }
      },
      {
        type: "checkpoint",
        id: "cp-ab-1",
        prompt: "Art yakıcı (Afterburner) devredeyken neden egzoz lülesinin kesit alanı mekanik olarak genişletilir?",
        options: [
          "Türbin sonrası ek yanmayla aşırı ısınan ve genleşen gazın motorda geri basınç (stall) yaratmadan yüksek hızla çıkabilmesi için.",
          "Kompresörün durdurulabilmesi için.",
          "Motor gürültüsünü sıfıra indirmek için.",
          "Yakıt tüketimini azaltmak için."
        ],
        correctIndex: 0,
        explanation:
          "Ek yanma egzoz gazının sıcaklığını ve hacmini aniden artırır. Sabit alanlı bir lüle akışı boğarak kompresör stall'ına yol açacağından değişken alanlı lüle açılarak yüksek debili sıcak gazın güvenle hızlanması sağlanır."
      }
    ]
  },
  {
    id: "noise-suppression",
    number: "7.8",
    title: "Motor Gürültüsü ve Gürültü Bastırma",
    englishTitle: "Engine Noise & Suppression",
    slideRange: "Slayt 45–50",
    summary:
      "Jet kayma tabakası (shearing action) gürültüsü, yüksek baypasın akustik etkisi, chevron lüleler ve petek dokulu akustik astarlar.",
    keyTakeaways: [
      "Jet motoru gürültüsünün baskın kaynağı, yüksek hızlı sıcak egzoz jeti ile durgun ortam havası arasındaki kayma (shearing) türbülansıdır.",
      "Yüksek baypaslı motorlar ortalama çıkış hızını düşürerek saf jetlere göre algılanan gürültüyü (EPNdB) dramatik biçimde azaltır.",
      "Chevron (testere dişli) lüleler karışımı hızlandırarak jet gürültüsünü bastırır; akustik astarlar (acoustic liners) kaporta içi sesi emer."
    ],
    blocks: [
      {
        type: "text",
        paragraphs: [
          "Uçak motorlarında gürültü başlıca fan, kompresör, türbin ve **egzoz jeti** kaynaklıdır. Egzoz jeti atmosferdeki görece durgun havayla buluştuğunda güçlü bir **kayma hareketi (shearing action)** oluşur; lülenin 10–30 çap gerisinde geniş bir alçak frekanslı türbülans gürültü bölgesi meydana gelir.",
          "Gürültüyü azaltmak için iki temel aerodinamik yöntem uygulanır: (1) **Yüksek baypas oranı** ile egzoz jetinin atmosfere göre bağıl hızını düşürmek, (2) **Loblu veya Chevron (testere dişli) lüleler** (örn. Boeing 787 GEnx motorları) kullanarak sıcak ve soğuk akışın karışımını kontrollü biçimde hızlandırmak."
        ]
      },
      {
        type: "steps",
        title: "Akustik Astar (Acoustic Liner) Katmanları (Slayt 50)",
        items: [
          {
            badge: "1. Ön Yüzey",
            title: "Perforated Facesheet (Delikli Yüzey)",
            detail: "Hava akışıyla temas eden delikli yüzey ses dalgalarının hücre içine girmesine izin verir."
          },
          {
            badge: "2. Çekirdek",
            title: "Honeycomb Support (Bal Peteği Yapı)",
            detail: "Helmholtz rezonatörü gibi davranarak belirli frekanslardaki ses enerjisini ısıya çevirip sönümler."
          },
          {
            badge: "3. Arka Tabaka",
            title: "Solid Backing Sheet (Kapalı Arka Levha)",
            detail: "Ses dalgalarını geri yansıtarak yıkıcı girişim (faz iptali) oluşturur ve yapısal bütünlük sağlar."
          }
        ]
      }
    ]
  },
  {
    id: "vtol-stol-placement",
    number: "7.9",
    title: "VTOL / STOL, Pervaneler ve Motor Yerleşimi",
    englishTitle: "VTOL / STOL, Propellers & Engine Locations",
    slideRange: "Slayt 51–74",
    summary:
      "Kısa pist yardımcıları, 4 VTOL yaklaşımı, ağırlık merkezi (C.G.) denge şartı, 5 vektörel lüle tipi ve gömülü vs. podlu motor yerleşimi.",
    keyTakeaways: [
      "VTOL uçuşta net itki vektörünün uçağın Ağırlık Merkezinden (C.G.) geçmesi zorunludur; aksi halde kontrolsüz yunuslama (pitch) momenti oluşur.",
      "5 vektörel lüle tipi: Vectoring Flaps, Bucket (Clamshell), Rotating (3-Bearing Swivel / F-35B), Ventral ve Elbow (Harrier).",
      "Pervane kanatları burulmuş kanat profillerinden (twisted airfoil) oluşur; kök açısı yüksek, uç açısı düşüktür."
    ],
    blocks: [
      {
        type: "steps",
        title: "4 Temel VTOL / STOL Güçlendirilmiş Taşıma Yöntemi (Slayt 54–69)",
        items: [
          {
            badge: "Yöntem 1",
            title: "Egzoz Akışını Yönlendirme (Thrust Vectoring)",
            detail: "Mevcut ana motorun egzozu vektörel lülelerle aşağı çevrilir (örn. Harrier dörtlü dirsek lüleleri)."
          },
          {
            badge: "Yöntem 2",
            title: "Yalnızca Kaldırma Motorları (Lift-Only Engines)",
            detail: "Seyir motoruna (L/C) ek olarak yalnızca dikey kalkış/inişte çalışan ayrı dikey motorlar (L) kullanılır."
          },
          {
            badge: "Yöntem 3",
            title: "Uzak Kaldırma Sistemi (Remote Lift System)",
            detail: "F-35B'de olduğu gibi ana motor şaftıyla öndeki LiftFan döndürülür, arkada 3 yataklı döner lüle ve kanatlarda yuvarlanma (roll) lüleleri dengeyi sağlar."
          },
          {
            badge: "Yöntem 4",
            title: "Dönen Motorlar / Rotorlar (Tiltrotor & eVTOL)",
            detail: "Motor kaportası veya rotorun tamamı 90° döner (V-22 Osprey Tiltrotor, Tilt Nacelle, çok rotorlu eVTOL'ler)."
          }
        ]
      },
      {
        type: "callout",
        tone: "warning",
        title: "Kritik Denge Kuralı (Slayt 59)",
        body: "Dikey havada asılı kalışta (hover) aerodinamik kontrol yüzeyleri (elevator, aileron) etkisizdir. Bu nedenle tüm kaldırma kuvvetlerinin bileşkesi tam olarak **Ağırlık Merkezinden (Center of Gravity — C.G.)** geçmelidir."
      },
      {
        type: "diagram3d",
        preset: {
          engine: "vtol",
          title: "3D VTOL 3-Bearing Swivel Lüle & C.G. Dengesi",
          caption: "'Vektör Açısı (0°–90°)' kaydırıcısıyla seyirden dikey inişe geçişi ve C.G. denge vektörünü canlı incele.",
          cutaway: false,
          vtolAngle: 90
        }
      },
      {
        type: "compare",
        title: "Çekici (Tractor) vs. İtici (Pusher) Pervane & Motor Yerleşimi",
        columns: ["Konfigürasyon", "Temel Avantajlar", "Ödünleşimler (Trade-offs)"],
        rows: [
          [
            "Tractor (Önde Pervane)",
            "Motor soğutması mükemmel; pervane bozulmamış temiz havayla çalışır.",
            "Pervane akışı gövde üzerinde sürüklemeyi ve kabin gürültüsünü artırabilir."
          ],
          [
            "Pusher (Arkada Pervane)",
            "Gövde temiz havada uçar (düşük sürtünme), kabin sessiz, pilot görüşü geniş.",
            "Motor soğutması zorlaşır; pervane gövde/kanat art izinde (wake) çalışır."
          ],
          [
            "Podded (Kaportalı / Kanat Altı)",
            "Kolay bakım, düşük kabin gürültüsü, kanat eğilme yükünü hafifletir.",
            "Yerden taş/FOD yutma riski, pod sürüklemesi, kanat etkileşimi."
          ],
          [
            "Buried (Gövde/Kanat İçi Gömülü)",
            "Düşük aerodinamik sürükleme ve düşük radar izi (askeri uçaklar).",
            "Zor bakım erişimi, karmaşık giriş kanalları ve C.G. kısıtları."
          ]
        ]
      },
      {
        type: "checkpoint",
        id: "cp-vtol-1",
        prompt: "F-35B gibi STOVL/VTOL uçaklarında ana motorun arkasındaki döner lüleye ek olarak gövde önünde bir LiftFan bulunmasının temel fiziksel nedeni nedir?",
        options: [
          "Net dikey itki bileşkesinin uçağın Ağırlık Merkezinden (C.G.) geçmesini sağlayarak yunuslama (pitch) dengesini kurmak.",
          "Yalnızca süpersonik hızda art yakıcıyı soğutmak.",
          "Uçağın pist frenlerini devre dışı bırakmak.",
          "Pervane kanatlarının burulmasını ortadan kaldırmak."
        ],
        correctIndex: 0,
        explanation:
          "Ana motor uçağın arkasında konumlandığı için tek başına aşağı yönlendirilen egzoz uçağın burnunu aşağı bastırır. Öndeki LiftFan karşı tork üreterek toplam dikey kuvvetin C.G. üzerinden geçmesini sağlar."
      }
    ]
  }
];

export const ENGINES_QUESTIONS: AeroQuestion[] = [
  {
    id: "q-eng-01",
    sectionId: "classification-piston",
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
      "Pistonlu motorların en büyük avantajları ucuz olmaları ve düşük hızlarda az yakıt tüketmeleridir. Ağırlık, titreşim, gürültü ve yüksek hızda verim kaybı ise temel dezavantajlarıdır."
  },
  {
    id: "q-eng-02",
    sectionId: "jet-principles-components",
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
      "Yanma odasından önceki bileşenler (Giriş, Fan ve Kompresör) Soğuk Bölgeyi; Yanma Odası, Türbin ve Egzoz Lülesi ise Sıcak Bölgeyi oluşturur."
  },
  {
    id: "q-eng-03",
    sectionId: "jet-principles-components",
    difficulty: "orta",
    prompt: "Tek şaftlı eksenel akışlı bir turbojet motorunda (Slayt 14 profili) sırasıyla Toplam Basınç, Sıcaklık ve Eksenel Hız hangi istasyonlarda tepe (maksimum) değerine ulaşır?",
    options: [
      "Kompresör çıkışı — Yanma odası — Egzoz lülesi çıkışı",
      "Giriş — Türbin — Kompresör",
      "Yanma odası — Egzoz lülesi — Türbin",
      "Türbin — Kompresör — Yanma odası"
    ],
    correctIndex: 0,
    explanation:
      "Kompresör basıncı zirveye taşır, yanma odası sıcaklığı maksimuma (~2000 °C alev) çıkarır, egzoz lülesi ise kalan basıncı kinetik enerjiye dönüştürerek eksenel hızı zirveye çıkarır."
  },
  {
    id: "q-eng-04",
    sectionId: "jet-principles-components",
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
      "Slayt 15'te vurgulandığı gibi, aksiyal kompresörlerde hava dönme eksenine paralel ilerlerken santrifüj kompresörlerde merkezden dışa doğru eksene dik yönlendirilir."
  },
  {
    id: "q-eng-05",
    sectionId: "turbojet-turbofan",
    difficulty: "temel",
    prompt: "Modern ticari yolcu uçaklarındaki yüksek baypaslı turbofan motorlarının tipik Baypas Oranı (BPR) aralığı nedir?",
    options: ["0.1:1 – 0.5:1", "1:1 – 2:1", "5:1 – 12:1", "50:1 – 100:1"],
    correctIndex: 2,
    explanation:
      "Modern yüksek baypaslı ticari turbofanlarda BPR 5:1 ile 12:1 aralığındadır; bu sayede soğuk fan akışı toplam itkinin %70–%85'ini üretir."
  },
  {
    id: "q-eng-06",
    sectionId: "turbojet-turbofan",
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
      "İtki F = ṁ(Ve − V0) kütlesel debiyle doğrusal, ancak harcanan kinetik enerji ve jet gürültüsü hızın yüksek kuvvetleriyle artar. Büyük kütleyi ılımlı hızlandırmak hem itki verimini yükseltir hem gürültüyü keskin biçimde düşürür."
  },
  {
    id: "q-eng-07",
    sectionId: "turboprop-propfan-turboshaft",
    difficulty: "orta",
    prompt: "Turboshaft motorunu turboprop motorundan ayıran temel uygulama ve mekanik özellik nedir?",
    options: [
      "Turboshaft motorlar helikopterlerde kullanılır; türbin gücü şaft ve dişli kutusu aracılığıyla hem kaldırma hem kontrol sağlayan rotora aktarılır.",
      "Turboshaft motorlarda kompresör bulunmaz.",
      "Turboprop motorlar yalnızca uzayda çalışır.",
      "Turboshaft motorlar itkinin %90'ını egzoz jetinden üretir."
    ],
    correctIndex: 0,
    explanation:
      "Turboshaft motorlarda rotor doğrudan türbin miline bağlı değildir; şaft ve dişli kutusu üzerinden helikopter rotorunu tahrik eder."
  },
  {
    id: "q-eng-08",
    sectionId: "ramjet-scramjet-rocket",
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
      "Scramjet (Supersonic Combustion Ramjet), hipersonik hızlarda akışı ses altına indirmeden yakarak aşırı sıcaklık ve şok kayıplarının önüne geçer."
  },
  {
    id: "q-eng-09",
    sectionId: "thrust-reversers",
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
      "Yüksek baypaslı turbofanlarda itkinin %70–%85'i soğuk baypas akışından geldiği için, kaportanın geriye kayıp blocker door + cascade kanatçıklarıyla soğuk akışı öne çevirmesi en etkili ve termal olarak en güvenli çözümdür."
  },
  {
    id: "q-eng-10",
    sectionId: "afterburners",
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
      "Türbin kanatları aşırı sıcaklığa dayanamayacağı için art yakıcı yanması daima türbinden sonra, değişken egzoz lülesinden hemen önce gerçekleştirilir."
  },
  {
    id: "q-eng-11",
    sectionId: "noise-suppression",
    difficulty: "orta",
    prompt: "Modern jet motoru egzozlarındaki testere dişli 'Chevron' lülelerin temel amacı nedir?",
    options: [
      "Sıcak egzoz jeti ile soğuk çevre havasının karışımını hızlandırarak kayma kaynaklı türbülans gürültüsünü azaltmak",
      "Motorun baypas oranını sıfıra indirmek",
      "Art yakıcı alevini güçlendirmek",
      "Kompresör basınç oranını iki katına çıkarmak"
    ],
    correctIndex: 0,
    explanation:
      "Chevron lüleler sıcak ve soğuk akış sınırında kontrollü girdaplar oluşturarak jetin daha hızlı karışmasını sağlar ve düşük frekanslı kayma (shearing) gürültüsünü belirgin biçimde bastırır."
  },
  {
    id: "q-eng-12",
    sectionId: "vtol-stol-placement",
    difficulty: "sınav",
    prompt: "Pervane (propeller) kanatları neden kökten uca doğru burulmuş (twisted) bir açı dağılımına sahiptir?",
    options: [
      "Kanat ucu kökten çok daha yüksek teğetsel hızla döndüğünden, tüm kanat boyunca optimum hücum açısını koruyabilmek için kök açısı yüksek, uç açısı düşük yapılır.",
      "Sadece estetik görünüm ve radar gizliliği için.",
      "Uç kısmın daha yüksek hücum açısıyla stall'a girmesi için.",
      "Pervanenin ters yönde de dönebilmesi için."
    ],
    correctIndex: 0,
    explanation:
      "Dönen bir pervanede r yarıçapı arttıkça teğetsel hız ω·r artar. İleri uçuş hızıyla bileşke akış açısı uçta daha yatık olduğundan, kanadın her kesitinde verimli hücum açısı elde etmek için pitch açısı (β) kökte büyük, uçta küçüktür."
  }
];
