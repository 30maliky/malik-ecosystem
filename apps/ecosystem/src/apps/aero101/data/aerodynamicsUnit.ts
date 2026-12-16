import type { AeroQuestion, AeroSection, AeroUnit } from "../types";

export const AERODYNAMICS_META = {
  courseCode: "AERO 101",
  courseName: "Uçak Mühendisliğine Giriş",
  unitNumber: 6,
  unitTitle: "Aerodynamics & Wings",
  unitSubtitle: "Atmosfer, Bernoulli, Airfoil, Kanat Konfigürasyonları, Kontrol Yüzeyleri ve Helikopterler",
  instructor: "Dr. Öğr. Üyesi Onur Son · GTÜ"
} as const;

export const AERODYNAMICS_SECTIONS: AeroSection[] = [
  /* ================================================================
   * 6.1 Atmosfer, Basınç Türleri, Bernoulli ve Süreklilik
   * ================================================================ */
  {
    id: "aero-atmosphere-bernoulli",
    number: "6.1",
    shortTitle: "6.1 Atmosfer, Basınç & Bernoulli",
    title: "Atmosfer, Basınç Türleri, Bernoulli ve Süreklilik",
    englishTitle: "Atmosphere, Pressure Types, Bernoulli & Continuity",
    summary:
      "Atmosfer bileşimi ve standart değerler, statik/durma/dinamik basınç, Pitot–statik tüp, Bernoulli ve Süreklilik denklemleri.",
    whyLearn:
      "Bir kanadın nasıl taşıma ürettiğini veya bir hız göstergesinin (Pitot tüpü) uçağın hızını nasıl ölçtüğünü anlamak için önce havanın basınç, yoğunluk ve hız ilişkilerini bilmek zorunludur.",
    examFocus: [
      "Deniz seviyesi standart değerleri (p ≈ 10^5 Pa, T ≈ 300 K, ρ ≈ 1.23 kg/m³) ve seyir irtifasında kabin basınçlandırmasının nedeni (<200 mbar).",
      "Statik, Durma (Stagnation) ve Dinamik basınç farkları ile Pitot–statik tüpün çalışma prensibi.",
      "Bernoulli (V↑ ⇒ p↓) günlük yaşam örnekleri (branda, sollama, hızlı tren sarı çizgi, falso) ve Süreklilik denklemi."
    ],
    terms: [
      {
        term: "Static Pressure (p)",
        meaning: "Hareketli akışa göre ölçülen, akışkan moleküllerinin rastgele çarpışmalarından doğan basınç."
      },
      {
        term: "Stagnation Pressure (p₀)",
        meaning: "Akış sıfır hıza yavaşlatıldığında tüm kinetik enerjinin basınca dönüşmesiyle oluşan toplam basınç."
      },
      {
        term: "Dynamic Pressure (q)",
        meaning: "Durma ve statik basınç farkı (½ρV²); akışkanın birim hacmindeki kinetik enerjisi."
      },
      {
        term: "Pitot–Static Tube",
        meaning: "Uçtan durma basıncını, yan deliklerden statik basıncı ölçerek farktan hava hızını hesaplayan sensör."
      }
    ],
    blocks: [
      {
        type: "concept",
        title: "Atmosferin Bileşimi ve İrtifa Etkisi",
        paragraphs: [
          "Uçakların içinde hareket ettiği atmosfer yaklaşık olarak **%78 Azot (N₂)**, **%21 Oksijen (O₂)** ve **%1 Argon, Karbondioksit ve diğer gazlardan** oluşur.",
          "Deniz seviyesinde standart atmosfer değerleri yaklaşık olarak basınç **p ≈ 10⁵ Pa (1013.25 mbar)**, sıcaklık **T ≈ 300 K** ve yoğunluk **ρ ≈ 1.23 kg/m³** düzeyindedir. İrtifa arttıkça atmosfer basıncı ve yoğunluğu hızla düşer.",
          "Ticari yolcu uçakları tipik olarak **10–13 km** (tropopoz sınırı) irtifasında seyir yapar. Bu yükseklikte dış basınç **200 mbar'ın altına** indiği için yolcuların güvenliği adına **basınçlandırılmış kabin (pressurized cabin)** zorunludur."
        ]
      },
      {
        type: "formula",
        label: "İdeal Gaz Hal Denklemi & Ses Hızı",
        latex: "p = \\rho R T \\qquad , \\qquad a = \\sqrt{\\gamma R T}",
        intuition:
          "Havanın basıncı yoğunluk ve sıcaklıkla doğru orantılıdır; ses hızı ise yalnızca mutlak sıcaklığa (T) bağlıdır — irtifa arttıkça hava soğuduğu için ses hızı da düşer.",
        variables: [
          { symbol: "p", meaning: "Statik basınç", unit: "Pa" },
          { symbol: "\\rho", meaning: "Hava yoğunluğu", unit: "kg/m³" },
          { symbol: "T", meaning: "Mutlak sıcaklık", unit: "K" },
          { symbol: "a", meaning: "Ses hızı", unit: "m/s" }
        ]
      },
      {
        type: "aero3d",
        preset: {
          scene: "atmosphere",
          title: "3D Atmosfer Katmanları, Gaz Bileşimi & Kabin Basınçlandırma",
          caption:
            "İrtifa sürgüsünü 0 km'den 20 km'ye kaydırarak ISA basıncının (p), sıcaklığının (T), yoğunluğunun (ρ), ses hızının (a) ve kabin basınçlandırma sınırının canlı değişimini izle.",
          experimentPrompt:
            "İrtifayı 0 km'den 11 km (Tropopoz) seviyesine çıkar: dış basıncın 1013 mbar'dan ~226 mbar'a düştüğünü, sıcaklığın −6.5 K/km azalarak 216.65 K'de sabitlendiğini ve uçağın kabin uyarısının turuncuya döndüğünü gözlemle."
        }
      },
      {
        type: "callout",
        tone: "info",
        title: "Ekstra Derinlik: ISA Sıcaklık Azalma Oranı (Lapse Rate) ve Ses Hızı",
        body: "Uluslararası Standart Atmosfer (ISA) modelinde 0–11 km arası **Troposfer** katmanında sıcaklık her 1 km'de **6.5 K** düşer (288.15 K → 216.65 K). 11–20 km arası **Alt Stratosfer / Tropopoz** bölgesinde ise sıcaklık **216.65 K (−56.5 °C)** olarak sabit kalır. Ses hızı a = √(γRT) yalnızca sıcaklığa bağlı olduğundan deniz seviyesinde ~340 m/s iken 11 km seyir irtifasında ~295 m/s'ye iner; bu yüzden aynı gerçek hızda (TAS) yüksek irtifada Mach sayısı daha büyük çıkar!"
      },
      {
        type: "steps",
        title: "Üç Basınç Türü ve Pitot–Statik Tüp",
        items: [
          {
            badge: "p",
            title: "Statik Basınç (Static Pressure)",
            detail: "Akışkan moleküllerinin rastgele hareketiyle birim alana uyguladığı dik kuvvettir (p = F/A). Basınç farkı akışı her zaman yüksek basınçtan düşük basınca doğru başlatır."
          },
          {
            badge: "p₀",
            title: "Durma Basıncı (Stagnation / Total Pressure)",
            detail: "Hareketli akışın sıfır hıza kadar yavaşlatılmasıyla elde edilir; akışın tüm kinetik enerjisi basınç enerjisine dönüşür."
          },
          {
            badge: "q",
            title: "Dinamik Basınç (Dynamic Pressure)",
            detail: "Durma ve statik basınç arasındaki farktır (q = p₀ − p = ½ρV²). Pitot–statik tüp uçtaki delikten p₀, yan deliklerden p ölçer; bu farktan uçağın hızı V bulunur."
          }
        ]
      },
      {
        type: "formula",
        label: "Pitot–Statik Tüp Hız Denklemi (Sıkıştırılamaz Akış, M < 0.3)",
        latex: "q = p_0 - p = \\frac{1}{2}\\rho V^2 \\quad \\Longrightarrow \\quad V = \\sqrt{\\frac{2\\,(p_0 - p)}{\\rho}}",
        intuition:
          "Uçak kokpitindeki hava hızı göstergesi (Airspeed Indicator) doğrudan p₀ − p farkını ölçer. Hız 2 katına çıkarsa dinamik basınç q tam 4 katına çıkar! Mach 0.3 (~100 m/s) üzerinde havanın sıkıştırılabilirliği devreye girdiği için düzeltilmiş (izentropik) Pitot denklemi kullanılır.",
        variables: [
          { symbol: "p_0", meaning: "Durma (Stagnation) basıncı — burun deliği", unit: "Pa" },
          { symbol: "p", meaning: "Statik basınç — yan delikler (static taps)", unit: "Pa" },
          { symbol: "q", meaning: "Dinamik basınç (birim hacimdeki kinetik enerji)", unit: "Pa" },
          { symbol: "V", meaning: "Bağıl hava hızı (airspeed)", unit: "m/s" }
        ]
      },
      {
        type: "aero3d",
        preset: {
          scene: "pitot",
          title: "3D Pitot–Statik Tüp & Diferansiyel Manometre Laboratuvarı",
          caption:
            "Kesit görünümünü aç/kapa, hava hızını (V∞) artır ve merkez akış çizgisinin burun ucundaki Durma Noktası'nda (V = 0) kinetik enerjisini basınca çevirmesini izle.",
          experimentPrompt:
            "Hava hızını 80 m/s'den 160 m/s'ye (2 katına) çıkar: dinamik basıncın (q) ve alttaki turuncu manometre sütununun yaklaşık 4 kat büyüdüğünü gör!"
        }
      },
      {
        type: "formula",
        label: "Bernoulli Denklemi & Süreklilik Denklemi",
        latex: "p + \\frac{1}{2}\\rho V^2 + \\rho g h = \\text{sabit} \\qquad , \\qquad \\dot{m} = \\rho v A = \\text{sabit}",
        intuition:
          "Bernoulli, akışın potansiyel ve kinetik enerjisi arasındaki korunumu verir: yatay akışta hız artarsa statik basınç düşer (V↑ ⇒ p↓). Süreklilik gereği kesit büyüdükçe (A₁ < A₂ < A₃) hız azalır (v₁ > v₂ > v₃) ve basınç artar (p₁ < p₂ < p₃).",
        variables: [
          { symbol: "p", meaning: "Statik basınç", unit: "Pa" },
          { symbol: "\\frac{1}{2}\\rho V^2", meaning: "Dinamik basınç (birim hacimdeki kinetik enerji)", unit: "Pa" },
          { symbol: "\\rho g h", meaning: "Yükseklik (potansiyel) terimi", unit: "Pa" },
          { symbol: "\\dot{m}", meaning: "Kütlesel debi", unit: "kg/s" }
        ]
      },
      {
        type: "aero3d",
        preset: {
          scene: "venturi",
          title: "3D Süreklilik & Bernoulli Akış Tüneli (Venturi / Genişleyen Kanal)",
          caption:
            "Dar boğazda (A₂) parçacıkların hızlanıp turuncuya döndüğünü ve üstündeki piezometre basınç sütununun nasıl alçaldığını canlı gözlemle.",
          experimentPrompt:
            "Boğaz kesit oranını %80'den %35'e düşür: v₂ hızının ters orantıyla fırladığını, buna karşılık p₂ statik basıncının ve orta sıvı sütununun sertçe düştüğünü (V↑ ⇒ p↓) doğrula."
        }
      },
      {
        type: "compare",
        title: "Bernoulli Prensibinin Günlük Hayattaki 4 Klasik Örneği",
        columns: ["Olay", "Hızlı Akış Bölgesi", "Sonuç (Basınç Farkı)"],
        rows: [
          [
            "Hareket halindeki kamyon brandası",
            "Brandanın üstünden geçen dış hava hızlanır",
            "Üst basınç düşer → iç basınç brandayı dışa doğru şişirir"
          ],
          [
            "TIR'ı sollayan otomobil",
            "İki araç arasındaki dar aralıkta hava sıkışıp hızlanır",
            "Aradaki basınç düşer → dış basınç araçları birbirine doğru iter"
          ],
          [
            "Hızlı tren — 'Sarı Çizgiyi Geçmeyiniz'",
            "Trenin yanından sürüklenen yüksek hızlı hava",
            "Peron kenarında alçak basınç oluşur → yolcuyu trene doğru çeker"
          ],
          [
            "Dönen beyzbol/futbol topu (Magnus)",
            "Dönüş yönüyle akışın aynı olduğu tarafta hız artar",
            "O tarafta basınç düşer → top alçak basınç yönüne sapar (falso)"
          ]
        ]
      },
      {
        type: "aero3d",
        preset: {
          scene: "magnus",
          title: "3D Bernoulli & Magnus Etkisi — Dönen Topta Basınç Farkı ve Falso",
          caption:
            "Topun dönüş hızını ve yönünü (Backspin ↔ Topspin) değiştirerek hızlı/yavaş akış taraflarının ve sapma kuvveti okunun nasıl yön değiştirdiğini incele.",
          experimentPrompt:
            "Spin sürgüsünü +80% (Backspin) değerinden −80% (Topspin) değerine kaydır: alçak basınç bölgesinin ve Magnus kuvveti okunun anında yukarıdan aşağıya döndüğünü gözlemle."
        }
      },
      {
        type: "checkpoint",
        id: "cp-a1",
        prompt: "Giderek genişleyen bir boruda (A₁ < A₂ < A₃) sıkıştırılamaz akış ilerlerken hız ve statik basınç nasıl değişir?",
        options: [
          "Hız artar (v₁ < v₂ < v₃), statik basınç düşer (p₁ > p₂ > p₃)",
          "Hız azalır (v₁ > v₂ > v₃), statik basınç artar (p₁ < p₂ < p₃)",
          "Hem hız hem statik basınç sabit kalır",
          "Hız azalır (v₁ > v₂ > v₃), statik basınç da azalır (p₁ > p₂ > p₃)"
        ],
        correctIndex: 1,
        explanation:
          "Süreklilik denklemi (ρvA = sabit) gereği kesit alanı büyüdükçe hız düşer (v₁ > v₂ > v₃). Bernoulli denklemi gereği hız düştüğü için statik basınç artar (p₁ < p₂ < p₃)."
      }
    ]
  },

  /* ================================================================
   * 6.2 Aerostatik Kuvvet, Drag, Lift ve Aerodinamik Moment
   * ================================================================ */
  {
    id: "aero-aerostatics-forces",
    number: "6.2",
    shortTitle: "6.2 Aerostatik, Lift & Drag",
    title: "Aerostatik Kuvvet, Lift, Drag ve Moment",
    englishTitle: "Aerostatics, Buoyancy, Lift, Drag & Moment",
    summary:
      "Havanın statik (Buoyancy) ve dinamik (Lift & Drag) kuvvetleri, Airbus A300 sayısal kanıtı ve şekle bağlı sürükleme katsayısı (CD).",
    whyLearn:
      "Bir zeplin hareketsizken havada kalabilirken bir yolcu uçağının neden mutlaka yüksek hızla ilerlemesi gerektiğini sayısal olarak görmek, aerodinamik kuvvetlerin doğasını kavratır.",
    examFocus: [
      "Aerostatik (Buoyancy — hareketsizken bile var) ile Aerodinamik (Lift & Drag — sadece hareket varken var) kuvvet ayrımı.",
      "Airbus A300 örneği: Aerostatik kaldırma (0.5–1.6 ton) vs. uçak kütlesi (78–165 ton).",
      "Lift, Drag ve Moment denklemleri ile CD (sürükleme katsayısı) değerlerinin şekle göre karşılaştırılması."
    ],
    terms: [
      {
        term: "Buoyancy (FB)",
        meaning: "Bir cismin yerini değiştirdiği akışkanın ağırlığına eşit olan statik (aerostatik/hidrostatik) kaldırma kuvveti."
      },
      {
        term: "Drag (D)",
        meaning: "Akışkan içindeki harekete paralel ve ters yönde etki eden dinamik sürükleme kuvveti."
      },
      {
        term: "Lift (L)",
        meaning: "Cisim ile akışkan arasındaki bağıl hareket yönüne dik etki eden dinamik taşıma kuvveti."
      },
      {
        term: "Drag Coefficient (CD)",
        meaning: "Bir cismin ne kadar aerodinamik (streamlined) olduğunu ölçen boyutsuz sürükleme katsayısı."
      }
    ],
    blocks: [
      {
        type: "concept",
        title: "Havanın Uyguladığı İki Kuvvet Ailesi",
        paragraphs: [
          "Havanın bir cisme uyguladığı kuvvetler iki ana dala ayrılır: **Aerostatik kuvvetler (Buoyancy / Kaldırma)** ve **Aerodinamik kuvvetler (Lift ve Drag)**.",
          "**Aerostatik kuvvet (Buoyancy)** cisim ya da hava **hiç hareket etmese bile** ortaya çıkar; sıcak hava balonları ve zeplinler bu sayede durgun havada asılı kalır. **Lift ve Drag** ise **dinamik kuvvetlerdir** — yalnızca cisim ile hava arasında bağıl hareket varken oluşurlar."
        ]
      },
      {
        type: "formula",
        label: "Aerostatik Kaldırma Kuvveti (Arşimet / Buoyancy)",
        latex: "F_B = \\rho_{\\text{fluid}} \\, g \\, V_{\\text{object}}",
        intuition:
          "Kaldırma kuvveti, cismin hacmi kadar yer değiştiren havanın ağırlığına eşittir. Airbus A300 (V ≈ 1324 m³) için deniz seviyesinde yalnızca ~1.6 ton, 10 km irtifada ~0.5 ton çıkar; oysa uçak boş 78 ton, dolu 165 tondur — yani aerostatik kuvvet kesinlikle yetmez!",
        variables: [
          { symbol: "\\rho_{\\text{fluid}}", meaning: "Akışkanın (havanın) yoğunluğu", unit: "kg/m³" },
          { symbol: "g", meaning: "Yerçekimi ivmesi (9.81)", unit: "m/s²" },
          { symbol: "V_{\\text{object}}", meaning: "Cismin hacmi", unit: "m³" }
        ]
      },
      {
        type: "formula",
        label: "Aerodinamik Taşıma (Lift), Sürükleme (Drag) ve Moment",
        latex: "L = \\frac{1}{2}\\rho A V^2 C_L = p_d C_L A \\quad , \\quad D = \\frac{1}{2}\\rho A V^2 C_D = p_d C_D A \\quad , \\quad M = \\frac{1}{2}\\rho A V^2 C_M c = p_d C_M A c",
        intuition:
          "Üç büyüklük de dinamik basınç (p_d = ½ρV²) ve referans alan (A) ile orantılıdır. Hız iki katına çıktığında Lift ve Drag dört katına çıkar!",
        variables: [
          { symbol: "C_L, C_D, C_M", meaning: "Taşıma, sürükleme ve moment katsayıları", unit: "boyutsuz" },
          { symbol: "A", meaning: "Referans alan (kanat veya ön kesit alanı)", unit: "m²" },
          { symbol: "c", meaning: "Veter uzunluğu (chord)", unit: "m" },
          { symbol: "p_d", meaning: "Dinamik basınç (½ρV²)", unit: "Pa" }
        ]
      },
      {
        type: "compare",
        title: "Cismin Şekline Göre Sürükleme Katsayısı (CD)",
        columns: ["Geometri / Sistem", "Sürükleme Katsayısı (CD)", "Aerodinamik Yorum"],
        rows: [
          ["Streamlined Body (Damla Profili)", "0.04", "En düşük sürükleme; akış ayrılması minimumdur"],
          ["Streamlined Halfbody", "0.09", "Yüzeye oturmuş akıcı gövde"],
          ["Spor Otomobil (95 km/h)", "0.29", "Modern düşük dirençli araç gövdesi (A ≈ 2.1 m²)"],
          ["Küre (Sphere)", "0.47", "Orta düzey sürükleme"],
          ["Küp (Cube)", "1.05", "Keskin köşeler nedeniyle yoğun akış ayrılması"],
          ["Kısa Silindir (Short Cylinder)", "1.15", "Küt (bluff) cisim — damla profilinin ~29 katı CD"],
          ["Bisikletçi (Dik vs. Yarış Eğimi)", "1.1 → 0.9", "Eğilmek hem ön alanı (0.51 → 0.36 m²) hem CD'yi düşürür"]
        ]
      },
      {
        type: "checkpoint",
        id: "cp-a2",
        prompt: "Airbus A300 (hacim ≈ 1324 m³, boş kütle 78 ton) örneğinde 10 km irtifada aerostatik kaldırma kuvveti neden yetersiz kalır?",
        options: [
          "10 km irtifada yerçekimi sıfıra yaklaşır",
          "Hava yoğunluğu ~0.4 kg/m³'e düştüğü için kaldırma yalnızca ~0.5 ton olur, uçak ise en az 78 tondur",
          "Aerostatik kuvvet yalnızca uçağın hızı ses hızını geçince oluşur",
          "Uçakların hacmi zeplinlerden çok daha büyüktür"
        ],
        correctIndex: 1,
        explanation:
          "F_B = ρ·g·V = 0.4 × 9.81 × 1324 ≈ 5254 N ≈ 0.5 ton eder. 78–165 tonluk bir uçağı havada tutmak için hareketle üretilen aerodinamik Lift şarttır."
      }
    ]
  },

  /* ================================================================
   * 6.3 Airfoil Geometrisi, NACA Kodları, Hücum Açısı ve Stall
   * ================================================================ */
  {
    id: "aero-airfoils-stall",
    number: "6.3",
    shortTitle: "6.3 Airfoil, NACA & Stall",
    title: "Airfoil Geometrisi, NACA Kodları, Hücum Açısı ve Stall",
    englishTitle: "Airfoil Geometry, NACA Codes, Angle of Attack & Stall",
    summary:
      "Kanat profili terimleri, NACA 4-haneli kod okuma, sirkülasyonla taşıma oluşumu, CL–α eğrisi, stall ve ters airfoil (downforce).",
    whyLearn:
      "Kanat kesiti (airfoil) bir uçağın taşımasının ana kaynağıdır. Hücum açısı arttıkça taşımanın neden önce artıp sonra aniden çöktüğünü (stall) anlamak uçuş güvenliğinin kalbidir.",
    examFocus: [
      "Chord line, camber line, leading/trailing edge ve hücum açısı (α) tanımları.",
      "NACA 4-haneli kod okuma: NACA 2410 (%2 camber, %40 konum, %10 kalınlık) vs. NACA 0012 (simetrik, %12 kalınlık).",
      "Simetrik vs. kambur airfoil CL–α eğrisi farkı, Stall (akış ayrılması) ve iki altın kural."
    ],
    terms: [
      {
        term: "Chord Line (Veter Hattı)",
        meaning: "Airfoil'in hücum kenarı (leading edge) ile firar kenarını (trailing edge) birleştiren düz çizgi."
      },
      {
        term: "Camber Line (Kamburluk Hattı)",
        meaning: "Airfoil'in üst ve alt yüzeyleri arasındaki orta noktaların birleşim eğrisi."
      },
      {
        term: "Angle of Attack (α)",
        meaning: "Veter hattı (chord line) ile gelen bağıl hava akımı (relative wind) arasındaki açı."
      },
      {
        term: "Stall (Tutunma Kaybı)",
        meaning: "Hücum açısı kritik değeri aştığında akışın üst yüzeyden ayrılmasıyla taşıma katsayısının (CL) hızla düşmesi."
      }
    ],
    blocks: [
      {
        type: "concept",
        title: "Airfoil Taşımayı Nasıl Üretir?",
        paragraphs: [
          "Uçak kanatlarının enine kesitine **Airfoil** denir. Airfoil gelen hava akımını aşağı doğru saptırır ve etrafında bir **sirkülasyon (circulation)** oluşturur.",
          "Bu sirkülasyon nedeniyle airfoil'in **üst yüzeyinden geçen hava**, alt yüzeyinden geçen havaya göre **daha hızlı** akar. Bernoulli prensibi gereği hızın yüksek olduğu üst yüzeyde **düşük basınç**, alt yüzeyde ise **yüksek basınç** oluşur. Bu basınç farkı yukarı doğru net **Taşıma (Lift)** kuvvetini doğurur."
        ]
      },
      {
        type: "compare",
        title: "NACA 4-Haneli Airfoil Kodlaması ve Profil Karşılaştırması",
        columns: ["Profil", "1. Hane (Maks. Camber)", "2. Hane (Camber Konumu)", "Son 2 Hane (Maks. Kalınlık)", "α = 0° iken CL"],
        rows: [
          ["NACA 2410", "%2 chord", "%40 chord", "%10 chord (~%30'da)", "Pozitif (CL > 0)"],
          ["NACA 2412", "%2 chord", "%40 chord", "%12 chord", "Pozitif (CL > 0)"],
          ["NACA 0012", "%0 (Simetrik)", "%0", "%12 chord (~%30'da)", "Sıfır (CL = 0)"]
        ]
      },
      {
        type: "callout",
        tone: "warning",
        title: "Sınavın İki Altın Kuralı ve Stall Mekanizması",
        body: "1) **Lift sıfır olabilir, ama Drag her zaman vardır!** (Simetrik bir airfoil α = 0° açısında hiç taşıma üretmese de sürükleme üretir.)  2) **Genel kural olarak Lift artışı, Drag artışı pahasına elde edilir.** Hücum açısı α arttıkça CL doğrusal yükselir; ancak kritik açı (~15°–17°) aşılınca akış üst yüzeyden ayrılır (**flow separation**) ve **Stall** meydana gelerek taşıma hızla çöker."
      },
      {
        type: "concept",
        title: "Airfoil Ters Çevrilirse Ne Olur? (Downforce)",
        paragraphs: [
          "Bir airfoil ters (baş aşağı) yerleştirildiğinde alt yüzeydeki akış hızlanır ve basınç düşer; üst yüzeyde ise basınç yüksek kalır. Sonuç olarak yukarı doğru taşıma yerine aşağı doğru bastırma kuvveti (**Downforce**) oluşur.",
          "**Formula 1** ve yarış otomobillerinin ön ve arka kanatları bu prensiple çalışarak lastikleri asfalta bastırır ve yüksek hızda viraj tutuşunu artırır."
        ]
      },
      {
        type: "checkpoint",
        id: "cp-a3",
        prompt: "NACA 2410 kanat profili hakkında aşağıdakilerden hangisi doğrudur?",
        options: [
          "Simetriktir, maksimum kalınlığı %24'tür",
          "Maksimum kamburluğu %2, kamburluk konumu %40 chord ve maksimum kalınlığı %10 chord'dur",
          "Maksimum kamburluğu %10, kalınlığı %24 chord'dur",
          "α = 0° hücum açısında sıfır taşıma (CL = 0) üretir"
        ],
        correctIndex: 1,
        explanation:
          "NACA 4-haneli kodda ilk rakam maks. kamburluğu (%2), ikinci rakam konumunu (%40 chord), son iki rakam ise maks. kalınlığı (%10 chord) verir. Kambur olduğu için α = 0°'da pozitif taşıma üretir."
      }
    ]
  },

  /* ================================================================
   * 6.4 Kanat Konfigürasyonları: Konum, Dihedral, Taper ve Ok Açısı
   * ================================================================ */
  {
    id: "aero-wing-configurations",
    number: "6.4",
    shortTitle: "6.4 Kanat Konfigürasyonları",
    title: "Kanat Konfigürasyonları: Konum, Dihedral, Taper ve Ok Açısı",
    englishTitle: "Wing Configurations: Position, Dihedral, Taper & Sweep",
    summary:
      "Kanat sayısı, High/Low wing avantaj-dezavantajları, Dihedral yanal kararlılığı, Taper (sivrilme) ve Ok Açısı (Sweep) aerodinamiği.",
    whyLearn:
      "Kargo uçaklarının neden üstten kanatlı, yolcu jetlerinin neden geriye ok açılı ve hafifçe yukarı kalkık (dihedral) kanatlı tasarlandığını doğrudan mühendislik gerekçeleriyle açıklayabilmek için.",
    examFocus: [
      "High-wing vs. Low-wing avantaj ve dezavantajlarının karşılaştırılması.",
      "Dihedral açısının roll (yanal) kararlılığını 4 adımda (rüzgâr → yatış → sideslip → alçalan kanatta yüksek α) nasıl sağladığı.",
      "Taper (sivrilme) neden yapılır (uç yükünü ve eğilme momentini düşürmek, sürüklemeyi azaltmak) ve dezavantajı (üretim zorluğu).",
      "Sweep angle (ok açısı) kritik Mach sayısını nasıl artırır; geriye vs. ileriye ok açısı farkı."
    ],
    terms: [
      {
        term: "Dihedral Angle",
        meaning: "Kanat ile yatay düzlem arasındaki yukarı yönlü açı; uçağa doğal roll (yanal) kararlılığı verir."
      },
      {
        term: "Anhedral",
        meaning: "Negatif dihedral (kanatların aşağı eğimli olması); aşırı kararlılığı azaltıp manevra kabiliyeti sağlar."
      },
      {
        term: "Taper (Sivrilme)",
        meaning: "Kanat veterinin kökten (root chord) uca (tip chord) doğru daralması."
      },
      {
        term: "Sweep Angle (Λ)",
        meaning: "Kanat çeyrek veter hattının geriye veya ileriye eğim açısı; yüksek hızda dalga sürüklemesini azaltır."
      }
    ],
    blocks: [
      {
        type: "concept",
        title: "Kanatların 6 Sınıflandırma Ölçütü",
        paragraphs: [
          "Uçak kanatları altı temel mühendislik ölçütüne göre sınıflandırılır: **Kanat sayısı** (*Monoplane, Biplane, Triplane*), **konumu** (*High, Middle, Low, Parasol*), **yönelimi/dihedral**, **planform şekli** (*Rectangular, Tapered, Swept, Delta, Elliptical*), **ok açısı (Sweep)** ve **kanat ucu geometrisi**."
        ]
      },
      {
        type: "compare",
        title: "High-Wing (Üstten Kanat) vs. Low-Wing (Alttan Kanat)",
        columns: ["Kriter", "High-Wing (Örn. C-130 Kargo)", "Low-Wing (Örn. Yolcu Jetleri)"],
        rows: [
          [
            "Avantajlar",
            "Gövde yere yakın (kargo yükleme kolay) · Flaplar yere daha çok uzanabilir · Kanat altı motor boşluğu fazla",
            "İniş takımı yerleşimi kolay · Yapısal olarak güçlü (tek kiriş gövdeyi kesintisiz geçebilir)"
          ],
          [
            "Dezavantajlar",
            "İniş takımı gövdeye yerleştirilmek zorunda · Alçak gövde kuyruk açıklığını (tail clearance) daraltır",
            "Yükleme–boşaltma zor · Motor/kanat açıklığı için uzun iniş takımı gerekir"
          ]
        ]
      },
      {
        type: "steps",
        title: "Dihedral Açısı Roll (Yanal) Kararlılığını Nasıl Sağlar?",
        items: [
          {
            badge: "1",
            title: "Rüzgâr Darbesi (Gust)",
            detail: "Ani bir rüzgâr uçağı yuvarlar ve bir kanat aşağı düşer."
          },
          {
            badge: "2",
            title: "Yana Kayma (Sideslip)",
            detail: "Taşıma vektörü yana eğildiği için uçak alçalan kanat yönünde yana kaymaya (sideslip) başlar."
          },
          {
            badge: "3",
            title: "Asimetrik Hücum Açısı",
            detail: "Dihedral açısı nedeniyle yandan gelen akış, alçalan kanada yükselen kanada kıyasla daha büyük hücum açısıyla çarpar."
          },
          {
            badge: "4",
            title: "Kendiliğinden Düzelme",
            detail: "Alçalan kanat daha fazla Lift üretir ve uçağı pilot müdahalesi olmadan tekrar yatay konuma döndürür."
          }
        ]
      },
      {
        type: "concept",
        title: "Taper (Sivrilme) ve Ok Açısı (Sweep Angle)",
        paragraphs: [
          "**Neden Taper (Sivrilme) yapılır?** Dikdörtgen (rectangular) bir kanatta kanat ucundaki yük fazladır; bu da kanat kökünde büyük bir **eğilme momenti (bending moment)** yaratarak daha ağır bir yapı gerektirir. **Tapered kanat** uç yükünü azaltıp yapıyı hafifletir ve taşıma dağılımını eliptiğe yaklaştırarak **sürüklemeyi düşürür**. Ana dezavantajı **üretiminin daha zor** olmasıdır (bu yüzden küçük, ucuz uçaklarda sabit veterli kanat kullanılır).",
          "**Ok Açısı (Sweep Angle, Λ):** Ses hızına yakın uçan ticari jetler, iş jetleri ve savaş uçaklarında **yüksek hız sürüklemesini azaltmak** için kullanılır. Kanat profili yalnızca kendine dik hız bileşenini gördüğü için kritik Mach sayısı yükselir (**M_cr,swept ≈ M_cr / cos Λ**; örneğin 30° ok açısıyla 0.7 → 0.808). Genel olarak bir uçağın ok açısı ne kadar büyükse o kadar hızlı uçmak üzere tasarlanmıştır.",
          "**Geriye vs. İleriye Ok Açısı:** Yüksek hız sürükleme kazancı ikisinde de **eşittir**. Geriye ok açılı (*swept-back*) kanat **daha kararlıdır**; ileriye ok açılı (*forward-swept*) kanat **manevra kabiliyetini artırır** ancak **yapısal olarak üretimi çok zordur**. *Panavia Tornado* gibi **değişken ok açılı (variable sweep)** uçaklar ise düşük hızda düz, yüksek hızda geriye kapalı kanat kullanır."
        ]
      },
      {
        type: "checkpoint",
        id: "cp-a4",
        prompt: "İleriye ok açılı (forward-swept) bir kanadın geriye ok açılı kanada göre temel avantajı ve dezavantajı nedir?",
        options: [
          "Yüksek hızda daha az sürükleme üretir; ancak düşük hızda uçamaz",
          "Manevra kabiliyetini artırır; ancak yapısal olarak üretimi çok zordur",
          "Daha kararlıdır; ancak yakıt deposu alamaz",
          "Sadece ses altı hızlarda çalışır ve stall olmaz"
        ],
        correctIndex: 1,
        explanation:
          "Yüksek hız sürükleme kazancı ileri ve geri ok açısında eşittir. İleri ok açısının temel avantajı manevra kabiliyeti, temel dezavantajı ise yapısal (aeroelastik) zorluğudur."
      }
    ]
  },

  /* ================================================================
   * 6.5 Kontrol Yüzeyleri, Flaps/Slats ve Winglets
   * ================================================================ */
  {
    id: "aero-control-highlift-winglets",
    number: "6.5",
    shortTitle: "6.5 Kontrol, Flap & Winglet",
    title: "Kontrol Yüzeyleri, Flaps/Slats ve Winglets",
    englishTitle: "Control Surfaces, High-Lift Devices & Winglets",
    summary:
      "Roll/Pitch/Yaw eksenleri ve kontrol yüzeyleri, kalkış-inişte düşük hız problemi (Flaps/Slats), kuyruk tasarımları ve kanat ucu girdapları (Winglets).",
    whyLearn:
      "Uçağı üç eksende nasıl yönlendirdiğimizi, iniş sırasında hız yarıya inerken uçağın nasıl havada kaldığını ve kanat uçlarındaki kıvrık parçaların (winglet) neden yakıt tasarrufu sağladığını öğreniyoruz.",
    examFocus: [
      "Roll (Aileron), Pitch (Elevator) ve Yaw (Rudder) eşleştirmesi — kesin sınav sorusu.",
      "Kalkış ve inişte hız U düşükken yeterli Lift nasıl korunur? (Flap & Slat ile CL ve alan A artırılır).",
      "Flap (CL eğrisini yukarı/sola taşır) vs. Slat (akış ayrılmasını geciktirip stall açısını ~15°'den ~30°'ye çıkarır).",
      "Kanat ucu girdapları (wing-tip vortices) nasıl oluşur ve Winglet ne işe yarar?"
    ],
    terms: [
      {
        term: "Aileron (Kanatçık)",
        meaning: "Kanatların dış firar kenarında bulunan ve ters yönde hareket ederek Roll (yuvarlanma) kontrolü sağlayan yüzey."
      },
      {
        term: "Elevator & Rudder",
        meaning: "Elevator (yatay kuyruk) Pitch (yunuslama), Rudder (dikey kuyruk) Yaw (sapma) hareketini kontrol eder."
      },
      {
        term: "Flaps & Slats",
        meaning: "Kalkış ve inişte düşük hızda taşımayı artıran yüksek taşıma elemanları (Flap: firar, Slat: hücum kenarı)."
      },
      {
        term: "Winglets",
        meaning: "Alt yüzeyden üst yüzeye taşan havayı engelleyerek kanat ucu girdaplarını ve sürüklemeyi azaltan kanat ucu kıvrımları."
      }
    ],
    blocks: [
      {
        type: "compare",
        title: "Uçağın 3 Dönme Ekseni ve Birincil Kontrol Yüzeyleri",
        columns: ["Hareket (İngilizce)", "Türkçe Karşılık", "Kontrol Yüzeyi", "Konumu ve Çalışma Mantığı"],
        rows: [
          ["Roll", "Yuvarlanma", "Aileron (Kanatçık)", "Kanat dış firar kenarı — sağ/sol ters yönde hareket edip asimetrik Lift üretir"],
          ["Pitch", "Yunuslama", "Elevator (İrtifa Dümeni)", "Yatay stabilize (Horizontal Stabilizer) arkası — burnu yukarı/aşağı indirir"],
          ["Yaw", "Sapma", "Rudder (İstikamet Dümeni)", "Dikey stabilize (Vertical Stabilizer) arkası — burnu sağa/sola çevirir"]
        ]
      },
      {
        type: "callout",
        tone: "accent",
        title: "Klasik Sınav Sorusu: Kalkış ve İnişte Hız (U) Düşükken Yeterli Lift Nasıl Korunur?",
        body: "Taşıma formülü **L = ½ · CL · ρ · U² · A** olduğundan, kalkış ve inişte hız **U** düştüğünde taşımayı korumanın yolu **Flaps** ve **Slats** açarak taşıma katsayısını (**CL**) ve etkin kanat alanını (**A**) artırmaktır. Düz airfoil'de CL,max ≈ 1.5 iken flap ile ~2.4–2.67'ye, çift yarıklı (double-slotted) flap + slat ile **3.3–3.48** düzeyine çıkabilir!"
      },
      {
        type: "steps",
        title: "Yüksek Taşıma Elemanları, Spoiler ve Winglets",
        items: [
          {
            badge: "Flap",
            title: "Firar Kenarı Flapları (Plain, Split, Slotted, Fowler)",
            detail: "Kanadın kamburluğunu artırarak CL–α eğrisini yukarı ve sola kaydırır. Fowler flap hem geriye uzayarak kanat alanını (A) büyütür hem de aşağı eğilir."
          },
          {
            badge: "Slat",
            title: "Hücum Kenarı Slatları",
            detail: "Hücum kenarında açılan yarık, alt yüzeydeki yüksek enerjili havayı üst yüzeye aktararak akış ayrılmasını geciktirir ve stall açısını (~15°'den ~30°'ye) büyütür."
          },
          {
            badge: "Spoiler",
            title: "Spoiler / Hava Frenleri (Air Brakes)",
            detail: "Kanat üst yüzeyinde açılarak taşımayı (Lift) kırar ve sürüklemeyi (Drag) artırır; iniş sonrası frenlemede ve roll desteğinde kullanılır."
          },
          {
            badge: "Winglet",
            title: "Kanat Ucu Girdapları ve Winglets",
            detail: "Kanat altında yüksek, üstünde düşük basınç olduğu için hava kanat ucundan alta-üste döner ve kanat ucu girdapları (wing-tip vortices) oluşturur. Bu durum uçta taşımayı azaltır; winglets bu akışı engelleyip sürüklemeyi düşürür."
          }
        ]
      },
      {
        type: "checkpoint",
        id: "cp-a5",
        prompt: "Bir uçağın burnunu sağa veya sola çeviren (Yaw / Sapma) kontrol yüzeyi hangisidir?",
        options: [
          "Aileron (Kanatçık)",
          "Elevator (İrtifa Dümeni)",
          "Rudder (İstikamet Dümeni)",
          "Fowler Flap"
        ],
        correctIndex: 2,
        explanation:
          "Rudder (dikey stabilize üzerinde) Yaw (sapma), Elevator (yatay stabilize üzerinde) Pitch (yunuslama), Aileron (kanat uçları) ise Roll (yuvarlanma) hareketini kontrol eder."
      }
    ]
  },

  /* ================================================================
   * 6.6 Helikopter Aerodinamiği ve Tork Dengeleme
   * ================================================================ */
  {
    id: "aero-helicopters",
    number: "6.6",
    shortTitle: "6.6 Helikopter Aerodinamiği",
    title: "Helikopter Aerodinamiği, Hareket ve Tork Dengeleme",
    englishTitle: "Helicopter Aerodynamics, Flight Control & Anti-Torque",
    summary:
      "Helikopterin ana bileşenleri, rotor palasındaki kuvvetler, rotor diskini eğerek ileri/geri uçuş ve tork tepkisini dengeleme çözümleri.",
    whyLearn:
      "Sabit kanatlı uçaklarda taşıma için tüm gövdenin ileri gitmesi gerekirken, döner kanatlı (rotorcraft) araçların havada asılı kalma, ileri gitme ve kendi etrafında dönmeme (anti-torque) fiziğini anlamak için.",
    examFocus: [
      "Ana rotor palasına etki eden 3 temel kuvvet: Merkezkaç kuvveti (centrifugal), Lift ve Drag.",
      "Rotor diskinin öne/arkaya eğilmesiyle dikey bileşenin Lift, yatay bileşenin ileri/geri Thrust oluşturması.",
      "Tork tepkisi (Newton 3. Yasası): Ana rotor saat yönünde dönerse gövde ters yöne dönmek ister → Kuyruk rotoru veya ters dönen çift rotor çözümleri."
    ],
    terms: [
      {
        term: "Main Rotor",
        meaning: "Dönerek kendi hava akışını oluşturan ve helikopterin hem taşıma (Lift) hem itki (Thrust) kuvvetini üreten döner kanat sistemi."
      },
      {
        term: "Swashplate",
        meaning: "Pilotun kontrol girdilerini dönen ana rotor palalarının hatve (pitch) açısına aktaran mekanik eğik plaka mekanizması."
      },
      {
        term: "Tail Rotor (Anti-Torque)",
        meaning: "Ana rotorun gövdede oluşturduğu zıt yönlü dönme torkunu dengeleyen ve yaw kontrolü sağlayan kuyruk pervanesi."
      }
    ],
    blocks: [
      {
        type: "concept",
        title: "Ana Bileşenler ve Rotor Palasındaki Kuvvetler",
        paragraphs: [
          "Klasik tek rotorlu bir helikopter (*Bell UH-1H* örneği) şu temel parçalardan oluşur: **Main rotor** (ana rotor), **Stabilizer bar**, **Main transmission & swashplate** (ana şanzıman ve kontrol plakası), **Engine** (motor), **Tailboom** (kuyruk bomu), **Tail rotor** (kuyruk rotoru), dikey fin, senkronize elevatörler ve **kızak tipi iniş takımı (skid undercarriage)**.",
          "Dönen bir ana rotor palası aslında dönen bir kanattır (airfoil kesitlidir). Pala üzerine üç ana kuvvet etki eder: dışa doğru **Merkezkaç Kuvveti (Centrifugal Force)**, yukarı doğru **Taşıma (Lift)** ve dönüşe karşı koyan **Sürükleme (Drag)**."
        ]
      },
      {
        type: "steps",
        title: "İleri / Geri Hareket ve Tork Dengeleme (Anti-Torque)",
        items: [
          {
            badge: "İleri",
            title: "İleri Hareket (Forward Motion)",
            detail: "Ana rotor diski öne doğru eğildiğinde toplam taşıma vektörü öne yatar: dikey bileşen ağırlığı (Lift = Weight) dengeler, yatay bileşen ileri itki (Thrust) üretir."
          },
          {
            badge: "Geri",
            title: "Geri Hareket (Reverse Motion)",
            detail: "Ana rotor diski arkaya doğru eğildiğinde yatay bileşen geriye doğru Thrust oluşturarak helikopteri geri hareket ettirir."
          },
          {
            badge: "Tork",
            title: "Tork Tepkisi ve Dengeleme Çözümleri",
            detail: "Ana rotor palaları saat yönünde dönerken gövde tepki olarak saat yönünün tersine dönmek ister. Bu tork ya bir kuyruk rotoruyla ya da birbirine zıt yönde dönen çift rotorlarla (Tandem — Chinook, Koaksiyel veya iç içe geçen synchropter) dengelenir."
          }
        ]
      },
      {
        type: "checkpoint",
        id: "cp-a6",
        prompt: "Klasik tek ana rotorlu bir helikopterde kuyruk rotorunun (tail rotor) temel görevi nedir?",
        options: [
          "Helikopteri ileriye doğru itmek için ana itkiyi üretmek",
          "Ana rotorun gövdede oluşturduğu ters yönlü dönme torkunu dengelemek",
          "Motoru soğutmak için gövdeye hava çekmek",
          "Yalnızca iniş sırasında frenleme yapmak"
        ],
        correctIndex: 1,
        explanation:
          "Newton'un etki–tepki yasası gereği ana rotor döndükçe gövde ters yöne dönmek ister. Kuyruk rotoru yanal itki üreterek bu torku dengeler ve helikopterin burnunu yönlendirir."
      }
    ]
  }
];

export const AERODYNAMICS_QUESTIONS: AeroQuestion[] = [
  /* --- 6.1 Akış & Bernoulli --- */
  {
    id: "q-a1",
    sectionId: "aero-atmosphere-bernoulli",
    questionType: "Akış & Bernoulli",
    difficulty: "temel",
    prompt: "Ticari yolcu uçaklarının 10–13 km seyir irtifasında basınçlandırılmış kabine (pressurized cabin) ihtiyaç duymasının temel nedeni nedir?",
    options: [
      "Bu irtifada atmosfer basıncının 200 mbar'ın altına düşmesi",
      "Bu irtifada atmosferdeki oksijen oranının %78'e çıkması",
      "Deniz seviyesinde basıncın 200 mbar olması",
      "Bu irtifada yerçekiminin tamamen kaybolması"
    ],
    correctIndex: 0,
    explanation:
      "Deniz seviyesinde basınç ~1013 mbar iken 10–13 km seyir irtifasında 200 mbar'ın altına düşer; insan yaşamı için kabin içi basınçlandırma şarttır."
  },
  {
    id: "q-a2",
    sectionId: "aero-atmosphere-bernoulli",
    questionType: "Akış & Bernoulli",
    difficulty: "sınav",
    prompt: "Bir Pitot–statik tüpü uçağın hava hızını belirlemek için hangi iki basıncın farkını (dinamik basıncı) ölçer?",
    options: [
      "Atmosfer basıncı ile kabin basıncı",
      "Durma (Stagnation) basıncı ile Statik basınç",
      "Hidrostatik basınç ile ses hızı",
      "Sıcaklık ile yoğunluk farkı"
    ],
    correctIndex: 1,
    explanation:
      "Dinamik basınç q = p_stagnation − p_static = ½ρV² bağıntısıyla verilir. Pitot–statik tüp uçtan durma basıncını, yan deliklerden statik basıncı ölçerek V hızını bulur."
  },
  {
    id: "q-a3",
    sectionId: "aero-atmosphere-bernoulli",
    questionType: "Akış & Bernoulli",
    difficulty: "orta",
    prompt: "Hızlı tren istasyonlarında yolcuların 'Sarı Çizgiyi Geçmeyiniz' uyarısına uyması gerekmesinin aerodinamik nedeni nedir?",
    options: [
      "Trenin yanındaki hızlı hava akımı statik basıncı yükseltip yolcuyu geriye iter",
      "Trenin yanındaki yüksek hızlı hava akımı statik basıncı düşürdüğü için arkadaki yüksek basınç yolcuyu trene çeker",
      "Tren geçerken hava yoğunluğu sıfırlanır",
      "Süreklilik denklemi gereği trenin yanında hava hızı sıfırdır"
    ],
    correctIndex: 1,
    explanation:
      "Bernoulli denklemine göre hız artınca statik basınç düşer (V↑ ⇒ p↓). Trenin yanındaki alçak basınç bölgesi, yolcuyu trene doğru çeken tehlikeli bir kuvvet oluşturur."
  },

  /* --- 6.2 Aerostatik & Kuvvetler --- */
  {
    id: "q-a4",
    sectionId: "aero-aerostatics-forces",
    questionType: "Aerostatik & Kuvvetler",
    difficulty: "temel",
    prompt: "Aşağıdaki kuvvetlerden hangisi bir cisim akışkan içinde hiç hareket etmese bile (V = 0) ortaya çıkar?",
    options: [
      "Aerodinamik Taşıma (Lift)",
      "Aerodinamik Sürükleme (Drag)",
      "Aerostatik Kaldırma (Buoyancy)",
      "İndüklenmiş Sürükleme"
    ],
    correctIndex: 2,
    explanation:
      "Buoyancy (F_B = ρ·g·V) statik bir kuvvettir; cisim durgun haldeyken bile vardır (balon, zeplin). Lift ve Drag ise yalnızca bağıl hareket varken oluşan dinamik kuvvetlerdir."
  },
  {
    id: "q-a5",
    sectionId: "aero-aerostatics-forces",
    questionType: "Aerostatik & Kuvvetler",
    difficulty: "sınav",
    prompt: "Aynı referans alan, yoğunluk ve hız altında aşağıdaki şekillerden hangisi en düşük sürükleme katsayısına (CD) sahiptir?",
    options: [
      "Kısa silindir (Short cylinder, CD ≈ 1.15)",
      "Küp (Cube, CD ≈ 1.05)",
      "Küre (Sphere, CD ≈ 0.47)",
      "Damla profili (Streamlined body, CD ≈ 0.04)"
    ],
    correctIndex: 3,
    explanation:
      "Damla profili (streamlined body) akışın yüzeyi düzgünce takip etmesini sağlayarak akış ayrılmasını en aza indirir ve CD ≈ 0.04 ile en düşük sürüklemeyi verir."
  },

  /* --- 6.3 Airfoil & Stall --- */
  {
    id: "q-a6",
    sectionId: "aero-airfoils-stall",
    questionType: "Airfoil & Stall",
    difficulty: "sınav",
    prompt: "NACA 0012 ve NACA 2412 profilleri karşılaştırıldığında aşağıdakilerden hangisi doğrudur?",
    options: [
      "Her ikisi de simetriktir ve α = 0°'da sıfır taşıma üretir",
      "NACA 0012 simetriktir (α = 0°'da CL = 0); NACA 2412 kamburdur ve α = 0°'da pozitif taşıma üretir",
      "NACA 0012'nin maksimum kalınlığı %24, NACA 2412'nin %12'dir",
      "NACA 2412'de hiç sürükleme oluşmaz"
    ],
    correctIndex: 1,
    explanation:
      "NACA 0012'de ilk iki rakam '00' olduğu için kamburluk yoktur (simetrik, α=0° iken CL=0). NACA 2412 ise %2 kamburluğa sahiptir ve α=0°'da bile pozitif CL üretir."
  },
  {
    id: "q-a7",
    sectionId: "aero-airfoils-stall",
    questionType: "Airfoil & Stall",
    difficulty: "orta",
    prompt: "Bir airfoil'de hücum açısı (α) kritik değeri aştığında meydana gelen 'Stall' olayı için hangisi doğrudur?",
    options: [
      "Akış üst yüzeyden ayrılır ve taşıma katsayısı (CL) hızla düşer",
      "Sürükleme tamamen sıfıra iner",
      "Taşıma katsayısı sonsuza kadar doğrusal artmaya devam eder",
      "Hava yoğunluğu bir anda iki katına çıkar"
    ],
    correctIndex: 0,
    explanation:
      "Yüksek hücum açılarında akış üst yüzeyi takip edemeyip ayrılır (flow separation); oluşan türbülanslı girdaplar airfoil'in taşıma üretme kabiliyetini hızla düşürür."
  },
  {
    id: "q-a8",
    sectionId: "aero-airfoils-stall",
    questionType: "Airfoil & Stall",
    difficulty: "temel",
    prompt: "Airfoil aerodinamiğiyle ilgili aşağıdaki ifadelerden hangisi her zaman doğrudur?",
    options: [
      "Drag sıfır olabilir ama Lift her zaman vardır",
      "Lift sıfır olabilir ama Drag her zaman vardır",
      "Ters çevrilen airfoil hiçbir kuvvet üretmez",
      "Lift arttıkça Drag her zaman sıfıra yaklaşır"
    ],
    correctIndex: 1,
    explanation:
      "Dersin temel kuralı: 'Lift can be zero, but there is always drag.' Ayrıca genel olarak taşıma artışı sürükleme artışı pahasına elde edilir."
  },

  /* --- 6.4 Kanat Konfigürasyonu --- */
  {
    id: "q-a9",
    sectionId: "aero-wing-configurations",
    questionType: "Kanat Konfigürasyonu",
    difficulty: "orta",
    prompt: "Kargo uçaklarında (ör. C-130) sıklıkla High-Wing (üstten kanat) tercih edilmesinin başlıca avantajı nedir?",
    options: [
      "İniş takımlarının kanat içine çok kolay yerleştirilmesi",
      "Gövdenin yere yakın tutulabilmesi (yükleme kolaylığı) ve kanat altında motor/flap için geniş açıklık kalması",
      "Kuyruk açıklığının (tail clearance) maksimuma çıkması",
      "Tek bir kesintisiz kirişin gövdenin altından geçebilmesi"
    ],
    correctIndex: 1,
    explanation:
      "High-wing tasarımda gövde yere yakındır (kargo yükleme-boşaltma kolaydır), flaplar yere daha çok uzanabilir ve kanat altında motorlar için daha fazla boşluk vardır."
  },
  {
    id: "q-a10",
    sectionId: "aero-wing-configurations",
    questionType: "Kanat Konfigürasyonu",
    difficulty: "sınav",
    prompt: "Kanatlara verilen pozitif Dihedral açısının (kanatların yukarı doğru eğimli olmasının) temel aerodinamik işlevi nedir?",
    options: [
      "Yüksek hızda dalga sürüklemesini azaltmak",
      "Uçağa doğal Roll (yanal) kararlılığı kazandırmak",
      "Kanat kökündeki eğilme momentini sıfırlamak",
      "Ses hızını aşmayı sağlamak"
    ],
    correctIndex: 1,
    explanation:
      "Bir rüzgâr uçağı yatırdığında uçak alçalan kanat yönüne kayar (sideslip). Dihedral nedeniyle alçalan kanat daha büyük hücum açısıyla karşılaşır, daha fazla Lift üretir ve uçağı düzeltir."
  },
  {
    id: "q-a11",
    sectionId: "aero-wing-configurations",
    questionType: "Kanat Konfigürasyonu",
    difficulty: "sınav",
    prompt: "Bir kanada Taper (kökten uca daralma) uygulanmasının iki temel mühendislik gerekçesi nedir?",
    options: [
      "Üretimi ucuzlatmak ve kanat ucu yükünü artırmak",
      "Uç yükünü azaltarak kökteki eğilme momentini düşürmek (daha hafif yapı) ve sürüklemeyi azaltmak",
      "Sadece görsel estetik ve daha uzun iniş takımı sağlamak",
      "Stall açısını 90°'ye çıkarmak"
    ],
    correctIndex: 1,
    explanation:
      "Tapered kanat, dikdörtgen kanada göre uç yükünü ve eğilme momentini azaltarak daha hafif bir yapı sağlar ve taşıma dağılımını optimize ederek sürüklemeyi düşürür."
  },
  {
    id: "q-a12",
    sectionId: "aero-wing-configurations",
    questionType: "Kanat Konfigürasyonu",
    difficulty: "sınav",
    prompt: "Ses hızına yakın seyir yapan yolcu ve savaş uçaklarında Sweep Angle (ok açısı) kullanılmasının temel amacı nedir?",
    options: [
      "Düşük hızda iniş mesafesini kısaltmak",
      "Yüksek seyir hızlarında sürüklemeyi azaltmak ve kritik Mach sayısını yükseltmek",
      "Kabin basıncını artırmak",
      "Kuyruk rotoruna duyulan ihtiyacı kaldırmak"
    ],
    correctIndex: 1,
    explanation:
      "Ok açısı, kanat profilinin gördüğü dik hız bileşenini küçültür (M_cr,swept ≈ M_cr / cos Λ) ve yüksek seyir hızlarında dalga sürüklemesini azaltır."
  },

  /* --- 6.5 Kontrol, Flap & Winglet --- */
  {
    id: "q-a13",
    sectionId: "aero-control-highlift-winglets",
    questionType: "Kontrol & Helikopter",
    difficulty: "sınav",
    prompt: "Kalkış ve iniş sırasında hava hızı U düşükken uçakların yeterli taşımayı (L = ½·CL·ρ·U²·A) koruyabilmesi için aşağıdakilerden hangisi yapılır?",
    options: [
      "Spoiler açılarak taşıma kırılır",
      "Flaps ve Slats açılarak taşıma katsayısı (CL) ve etkin kanat alanı (A) artırılır",
      "Aileronlar simetrik olarak yukarı kaldırılır",
      "Ok açısı maksimuma çıkarılır"
    ],
    correctIndex: 1,
    explanation:
      "Hız U düştüğünde L = ½·CL·ρ·U²·A dengesini korumak için Flap ve Slat açılır: Flap CL'yi ve Fowler tipinde alanı büyütür, Slat ise stall açısını yükselterek yüksek hücum açısında uçuşa izin verir."
  },
  {
    id: "q-a14",
    sectionId: "aero-control-highlift-winglets",
    questionType: "Kontrol & Helikopter",
    difficulty: "orta",
    prompt: "Kanat uçlarındaki Winglets (kanat ucu kıvrımları) hangi aerodinamik problemi azaltmak için tasarlanmıştır?",
    options: [
      "Kabin içindeki basınç düşüşünü",
      "Alt yüzeyden üst yüzeye hava taşmasıyla oluşan kanat ucu girdaplarını (wing-tip vortices) ve uçtaki taşıma kaybını",
      "Motor kompresöründeki sıcaklık artışını",
      "Yatay kuyruktaki yunuslama momentini"
    ],
    correctIndex: 1,
    explanation:
      "Kanat altındaki yüksek basınçlı hava kanat ucundan üstteki alçak basınçlı bölgeye dolanarak girdap oluşturur ve uçtaki taşımayı düşürür. Winglets bu girdabı zayıflatarak sürüklemeyi azaltır."
  },

  /* --- 6.6 Helikopter --- */
  {
    id: "q-a15",
    sectionId: "aero-helicopters",
    questionType: "Kontrol & Helikopter",
    difficulty: "orta",
    prompt: "Bir helikopter havada asılı dururken ileri doğru harekete geçmek için ana rotor diskine nasıl bir kontrol uygulanır?",
    options: [
      "Ana rotor diski öne doğru eğilir; böylece taşımanın yatay bileşeni ileri itki (Thrust) üretir",
      "Ana rotor durdurulup yalnızca kuyruk rotoru çalıştırılır",
      "Ana rotor diski arkaya doğru eğilir",
      "Sadece kızak iniş takımları açılır"
    ],
    correctIndex: 0,
    explanation:
      "Ana rotor diski öne eğildiğinde toplam taşıma vektörü öne yatar: dikey bileşen ağırlığı dengelerken yatay bileşen ileri doğru Thrust üretir."
  }
];

export const AERODYNAMICS_UNIT: AeroUnit = {
  id: "aerodynamics",
  routeId: "aerodynamics",
  number: AERODYNAMICS_META.unitNumber,
  title: AERODYNAMICS_META.unitTitle,
  englishTitle: "Aerodynamics & Wings",
  subtitle: AERODYNAMICS_META.unitSubtitle,
  courseCode: AERODYNAMICS_META.courseCode,
  instructor: AERODYNAMICS_META.instructor,
  sections: AERODYNAMICS_SECTIONS,
  questions: AERODYNAMICS_QUESTIONS
};
