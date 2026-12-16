import type { AeroQuestion, AeroSection, AeroUnit } from "../types";

export const ETHICS_META = {
  courseCode: "AERO 101",
  courseName: "Uçak Mühendisliğine Giriş",
  unitNumber: 8,
  unitTitle: "Ethics",
  unitSubtitle: "Mühendislik Etiği, Havacılık Vaka Analizleri ve Akademik Dürüstlük",
  instructor: "GTÜ Uçak Mühendisliği"
} as const;

export const ETHICS_SECTIONS: AeroSection[] = [
  {
    id: "ethics-morality-law",
    number: "8.1",
    shortTitle: "8.1 Etik, Ahlak ve Hukuk Matrisi",
    title: "Etik, Ahlak, Mesleki Etik ve Hukuk Matrisi",
    englishTitle: "Ethics, Morality, Professional Ethics & Law vs. Morality",
    summary:
      "Etik, ahlak ve mesleki etik kodlarının farkı; 'herkes için en iyisi' ilkesi ve 2×2 Hukuk–Ahlak matrisi.",
    whyLearn:
      "Bir mühendisin kararı sadece 'yasal mı?' sorusuyla ölçülmez. Hukukun izin verdiği bir uygulama ahlaki olmayabilir; bu yüzden etik ile hukuk arasındaki ayrımı netleştirmek tüm ünitenin temelidir.",
    examFocus: [
      "Ethics, Morality ve Professional Ethics (Code of Ethics) kavramlarının farkları.",
      "Etik davranışın temel ölçütü: 'Herkes için en iyisini yapmak' (sadece yasal olanı veya kendine en iyisini değil).",
      "Hukuk–Ahlak 2×2 matrisindeki 4 kombinasyon ve her biri için gerçek örnekler."
    ],
    terms: [
      {
        term: "Ethics",
        meaning: "Bir bireyin veya grubun davranışlarını yöneten doğru ve yanlış ilkeleri."
      },
      {
        term: "Morality",
        meaning: "Bir kişinin veya toplumun doğru ve yanlışa dair inançları (yalan söylememek, başkalarına zarar vermemek gibi)."
      },
      {
        term: "Code of Ethics",
        meaning: "Bir meslek grubunun üzerinde uzlaştığı mesleki etik standartlar bütünü."
      }
    ],
    blocks: [
      {
        type: "concept",
        title: "Etik, Ahlak ve Mesleki Etik Arasındaki Fark",
        paragraphs: [
          "**Etik (Ethics)**, bir bireyin ya da grubun davranışlarını yönlendiren doğru–yanlış ilkeleridir. **Ahlak (Morality)** ise bir kişinin veya toplumun doğru ve yanlışa dair temel inançlarıdır (örneğin yalan söylememek, başkalarına zarar vermemek).",
          "**Mesleki Etik (Professional Ethics)** ise bir meslek mensuplarının kendi aralarında uzlaştığı ve herkesin uymasını beklediği profesyonel standartlardır. Bu standartların yazılı hâline **Etik Kodu (Code of Ethics)** denir."
        ]
      },
      {
        type: "callout",
        tone: "accent",
        title: "Temel Etik Ölçüt",
        body: "Bir davranışın etik olma olasılığı en yüksek olduğunda, kişi **herkes için en iyisini yapar** (*does what is best for everyone*). Sadece kendi çıkarını gözetmek, sonucu ne olursa olsun iyi niyetli olmak veya yalnızca yasaya uymak tek başına etik davranışı garanti etmez."
      },
      {
        type: "concept",
        title: "Hukuk ile Ahlakı Birbirine Karıştırma",
        paragraphs: [
          "Yasalar bir toplumun resmi kurallarıdır; ancak **yasal olan her şey ahlaki değildir** ve **ahlaki olan her şey her zaman yasal olmayabilir**. Mühendislik kararlarında hukuk minimum çizgidir, etik ise çok daha geniş bir sorumluluk alanıdır."
        ]
      },
      {
        type: "compare",
        title: "Hukuk ve Ahlak 2×2 Matrisi (Law vs. Morality)",
        columns: ["Kategori", "Açıklama", "Ders Örneği"],
        rows: [
          [
            "Yasal & Ahlaki (Legal & Moral)",
            "Hem kanunlara hem de toplumsal/etik değerlere tamamen uygundur.",
            "Bir sistemi veya uçağı güvenli olacak şekilde tasarlamak."
          ],
          [
            "Yasal & Ahlaksız (Legal & Immoral)",
            "Dönemin yasaları izin verse bile insan onuruna ve ahlaka aykırıdır.",
            "Amerikan İç Savaşı öncesinde ABD'de köle sahibi olmak."
          ],
          [
            "Yasadışı & Ahlaki (Illegal & Moral)",
            "Kuralı ihlal eder ama acil insani bir fayda/can kurtarma amacı taşır.",
            "Yaralı birine yardım etmek için 'park yasak' alanına park etmek."
          ],
          [
            "Yasadışı & Ahlaksız (Illegal & Immoral)",
            "Hem hukuken suçtur hem de temel ahlaki ilkelere ağır biçimde aykırıdır.",
            "Masum bir insanı öldürmek."
          ]
        ]
      },
      {
        type: "checkpoint",
        id: "chk-ethics-best",
        prompt: "Bir kişinin davranışı hangi durumda en yüksek olasılıkla etiktir?",
        options: [
          "Kendisi için en avantajlı olanı yaptığında",
          "Sonucu ne olursa olsun iyi niyetle hareket ettiğinde",
          "Herkes için en iyisini yaptığında",
          "Yalnızca yasal olanı yaptığında"
        ],
        correctIndex: 2,
        explanation:
          "Etik davranışın temel ölçütü, yalnızca kişisel çıkarı veya salt yasallığı değil, herkesin (kamunun) yararını gözeterek 'herkes için en iyisini yapmak'tır."
      }
    ]
  },
  {
    id: "engineering-roles",
    number: "8.2",
    shortTitle: "8.2 Mühendislik ve Rol Sorumlulukları",
    title: "Mühendislikte Etik, Toplumsal Etki ve Rol Sorumlulukları",
    englishTitle: "Engineering Ethics, Societal Impact & Role-Responsibilities",
    summary:
      "Mühendislerin ürün ve süreç kararlarının kitlesel sonuçları, 11 tipik etik başlık, sosyal–mesleki sorumluluk bağı ve rol sorumlulukları.",
    whyLearn:
      "Bir doktorun hatası bir hastayı etkileyebilirken, bir uçak mühendisinin tasarım veya onay hatası yüzlerce yolcunun yaşamını ve tüm sektörün güvenilirliğini doğrudan etkiler.",
    examFocus: [
      "Mühendislik hatalarının kitlesel sonuçları (köprü çökmesi, yakıt deposu, tıbbi cihaz, fabrika atığı/müsilaj).",
      "Mühendislikte 11 tipik etik konu (Safety, Compliance, Data Integrity, Conflict of Interest vb.).",
      "Sosyal sorumluluk ile mesleki sorumluluk arasındaki iki boyutlu ilişki.",
      "Kişisel ve mesleki rollerin doğurduğu sorumluluklar (özellikle Mühendis rolü)."
    ],
    terms: [
      {
        term: "Compliance",
        meaning: "Yasal düzenlemelere, havacılık standartlarına ve teknik şartnamelere eksiksiz uyum."
      },
      {
        term: "Conflict of Interest",
        meaning: "Kişisel veya maddi çıkarın, tarafsız mühendislik kararını etkileme riski (çıkar çatışması)."
      },
      {
        term: "Data Integrity",
        meaning: "Test, ölçüm ve analiz verilerinin eksiksiz, doğru ve tahrif edilmemiş olması."
      },
      {
        term: "Role-Responsibilities",
        meaning: "Bireyin üstlendiği toplumsal ve mesleki rollerden doğan etik yükümlülükler."
      }
    ],
    blocks: [
      {
        type: "concept",
        title: "Mühendisler Ne Yapar ve Kararları Neden Kritiktir?",
        paragraphs: [
          "Mühendisler iki ana alanda dünyayı şekillendirir: **ürünler inşa ederler** (cep telefonları, yapay kalp kapakçıkları, köprüler, uçaklar, otomobiller) ve **süreçler geliştirirler** (deniz suyunu içme suyuna dönüştürme, plastik şişe geri dönüşümü).",
          "Bu nedenle bir mühendisin tasarım, malzeme veya onay kararları tek bir kişiyi değil, **çok sayıda insanı** doğrudan etkiler. Yetersiz destekle tasarlanan bir köprü çökebilir; tampona çok yakın yerleştirilen bir araç yakıt deposu küçük bir kazada patlayabilir; kalibrasyonu bozuk bir tıbbi cihaz yanlış ilaç dozu verebilir; arıtılmadan nehirlere bırakılan fabrika atıkları denizleri kirletebilir (örneğin **Marmara Denizi müsilaj felaketi**)."
        ]
      },
      {
        type: "steps",
        title: "Mühendislikte Karşılaşılan 11 Tipik Etik Başlık",
        items: [
          {
            badge: "Güvenlik",
            title: "Safety & Acceptable Risk (Güvenlik ve Kabul Edilebilir Risk)",
            detail: "İnsan yaşamını riske atmayacak tasarım sınırlarını ve kabul edilebilir risk eşiğini belirlemek."
          },
          {
            badge: "Uyum",
            title: "Compliance & Confidentiality (Uyum ve Gizlilik)",
            detail: "Standartlara/yönetmeliklere uymak ve işveren/müşteri sırlarını korumak."
          },
          {
            badge: "Çevre",
            title: "Environmental Health & Societal Impact (Çevre ve Toplumsal Etki)",
            detail: "Projelerin doğaya, su kaynaklarına ve topluma uzun vadeli etkisini gözetmek."
          },
          {
            badge: "Veri",
            title: "Data Integrity & Accounting for Uncertainty (Veri Bütünlüğü ve Belirsizlik)",
            detail: "Deney verilerini saklamamak, çarpıtmamak ve mühendislik belirsizliklerini dürüstçe raporlamak."
          },
          {
            badge: "Dürüstlük",
            title: "Conflict of Interest, Honesty & Fairness (Çıkar Çatışması, Dürüstlük ve Adalet)",
            detail: "Çıkar çatışmalarını beyan etmek, aldatıcı davranmamak ve adil kararlar almak."
          }
        ]
      },
      {
        type: "callout",
        tone: "info",
        title: "Mühendislik Etiğinin İki Boyutu",
        body: "Mühendislik etiği iki temel gerçeğe dayanır: **(1)** Mühendisler topluma karşı **sosyal sorumluluk** taşımalıdır. **(2)** Sosyal sorumluluğu yerine getirebilmek, işini yetkin ve dürüst yapmayı yani **mesleki sorumluluğu** gerektirir."
      },
      {
        type: "compare",
        title: "Rol Sorumlulukları (Role-Responsibilities)",
        columns: ["Rol", "Temel Etik Sorumluluk"],
        rows: [
          ["Arkadaş (Friend)", "İyi bir dinleyici olmak; zor zamanlarda destek vermek."],
          ["Sporcu (Athlete)", "Kurallara uygun ve sportmence (fair play) oynamak."],
          ["Çalışan (Employee)", "İşe zamanında gelmek; verilen görevleri sorumlu biçimde tamamlamak."],
          ["Ebeveyn (Parent)", "Çocuklarının bakımını, güvenliğini ve gelişimini sağlamak."],
          ["Vatandaş (Citizen)", "Yasalara uymak, oy kullanmak, toplumsal yaşama katkı sunmak."],
          [
            "Mühendis (Engineer)",
            "Kamu güvenliğini korumak; yalnızca yetkin olduğu alanda, dürüst ve özenli çalışmak."
          ]
        ]
      },
      {
        type: "checkpoint",
        id: "chk-role-engineer",
        prompt: "Mühendislik etiğinin iki boyutu arasındaki ilişkiyi en doğru hangisi özetler?",
        options: [
          "Sosyal sorumluluk şirket yöneticilerine, mesleki sorumluluk mühendislere aittir.",
          "Mühendisler sosyal olarak sorumlu olmalıdır ve sosyal sorumluluk mesleki sorumluluğu gerektirir.",
          "Mesleki sorumluluk yalnızca işverenin kârını maksimize etmekle sınırlıdır.",
          "Rol sorumlulukları yalnızca kişisel yaşamda geçerlidir, meslekte geçerli değildir."
        ],
        correctIndex: 1,
        explanation:
          "Mühendislik etiği hem sosyal sorumluluğu hem de bunun ön koşulu olan mesleki sorumluluğu (yetkinlik, güvenlik, dürüstlük) birlikte gerektirir."
      }
    ]
  },
  {
    id: "nspe-canons-dilemma",
    number: "8.3",
    shortTitle: "8.3 NSPE İlkeleri ve Müşteri İklemi",
    title: "NSPE 6 Temel Etik İlkesi ve Gerçek Müşteri İklemi",
    englishTitle: "NSPE Fundamental Canons & Real-World Engineering Dilemma",
    summary:
      "NSPE'nin 6 temel mühendislik ilkesi, Türkiye üretimi cıvata vakasında doğru karar ve etik kodun varoluş nedeni.",
    whyLearn:
      "Uçak, Makine, İnşaat, Elektrik veya Yazılım fark etmeksizin tüm mühendislik dalları ortak etik ilkelerde birleşir. Sınavlarda NSPE ilkelerinin somut bir vaka üzerinden uygulanması sıkça sorulur.",
    examFocus: [
      "NSPE'nin 6 Temel İlkesi (özellikle 1. İlke: Kamu güvenliği, sağlığı ve refahını her şeyin üstünde tutmak).",
      "Türkiye üretimi cıvata (Bolts) ikileminde doğru davranış ve ilgili NSPE ilkeleri.",
      "'Mühendisler neden etik kodlara uymalıdır?' sorusunun kesin cevabı."
    ],
    terms: [
      {
        term: "NSPE",
        meaning: "National Society of Professional Engineers — Ulusal Profesyonel Mühendisler Birliği."
      },
      {
        term: "Paramountcy Clause",
        meaning: "NSPE 1. İlkesi: Mühendislerin kamu güvenliğini, sağlığını ve refahını her şeyin üstünde tutma yükümlülüğü."
      },
      {
        term: "Faithful Agent / Trustee",
        meaning: "İşveren veya müşteri adına sadık ve güvenilir vekil olarak hareket etmek."
      }
    ],
    blocks: [
      {
        type: "concept",
        title: "Tüm Mühendislik Dalları İçin Ortak Zemin",
        paragraphs: [
          "Uçak, İnşaat, Makine, Elektrik, Yazılım veya Endüstri mühendisliği gibi tüm disiplinlerin temel etik prensipleri ortaktır. Bu ortak çerçeve en net biçimde **NSPE (National Society of Professional Engineers)** tarafından belirlenen **6 Temel İlke (Fundamental Canons)** ile özetlenir."
        ]
      },
      {
        type: "steps",
        title: "NSPE — Mühendisliğin 6 Temel Etik İlkesi",
        items: [
          {
            badge: "İlke 1",
            title: "Hold paramount the safety, health, and welfare of the public",
            detail: "Kamu güvenliğini, sağlığını ve refahını her zaman en üstte tutmak (en öncelikli ilke)."
          },
          {
            badge: "İlke 2",
            title: "Perform services only in areas of their competence",
            detail: "Yalnızca eğitimli ve yetkin olunan uzmanlık alanlarında mühendislik hizmeti vermek."
          },
          {
            badge: "İlke 3",
            title: "Issue public statements only in an objective and truthful manner",
            detail: "Kamuoyuna yapılan açıklamaları yalnızca nesnel, kanıta dayalı ve doğru biçimde yapmak."
          },
          {
            badge: "İlke 4",
            title: "Act for each employer or client as faithful agents or trustees",
            detail: "Her işveren veya müşteri için sadık ve güvenilir bir vekil olarak hareket etmek."
          },
          {
            badge: "İlke 5",
            title: "Avoid deceptive acts",
            detail: "Her türlü aldatıcı, gizleyici veya yanıltıcı eylemden kesinlikle kaçınmak."
          },
          {
            badge: "İlke 6",
            title: "Conduct themselves honorably, responsibly, ethically, and lawfully",
            detail: "Mesleğin onurunu, itibarını ve toplumsal yararını yükseltecek biçimde onurlu, sorumlu, etik ve yasal davranmak."
          }
        ]
      },
      {
        type: "callout",
        tone: "warning",
        title: "Vaka İklemi: Türkiye Üretimi Cıvata (Bolts) Şartnamesi",
        body: "Acil bir projede müşteri şartnamesi **yalnızca Türkiye üretimi parça** kullanılmasını zorunlu kılıyor. Alt yüklenici ise işlevsel olarak tamamen özdeş fakat **yabancı menşeli cıvatalar** gönderiyor ve teslim tarihine çok az zaman kaldı. Teknik olarak güvenli görünse bile cıvataları gizlice kullanmak **NSPE İlke 4 (müşteriye sadık vekil)** ve **İlke 5 (aldatıcı eylemlerden kaçınmak)** maddelerinin açık ihlalidir. Doğru etik karar: **Sorunu müşteriye dürüstçe bildirmek ve bir sonraki adıma müşterinin karar vermesini sağlamaktır.**"
      },
      {
        type: "callout",
        tone: "info",
        title: "Mühendisler Neden Bir Etik Koda Uyar?",
        body: "Etik kodun temel amacı yalnızca davalardan kaçınmak veya maaşları artırmak değildir. Esas neden: **Kamunun sorumlu mühendislerden ne bekleme hakkı olduğuna dair net ve açık bir tanım sunmasıdır** (*provides a clear definition of what the public has a right to expect from responsible engineers*)."
      },
      {
        type: "checkpoint",
        id: "chk-nspe-bolts",
        prompt:
          "Şartname yalnızca Türkiye üretimi parça isterken alt yüklenici işlevsel olarak aynı yabancı cıvata göndermiştir. Proje çok acildir. Etik olarak ne yapılmalıdır?",
        options: [
          "İşlevsel olarak aynı olduğu için cıvataları kullanıp teslimatı zamanında bitirmek",
          "Durumu müşteriye bildirmek ve nasıl ilerleneceğine müşterinin karar vermesini sağlamak",
          "Cıvataları kullanıp faturada menşe bilgisini gizlemek",
          "Müşteriye haber vermeden alt yükleniciyi projeden atıp takvimi ertelemek"
        ],
        correctIndex: 1,
        explanation:
          "Aldatıcı eylemlerden kaçınmak (NSPE İlke 5) ve müşteriye sadık vekil olmak (NSPE İlke 4), teknik olarak özdeş olsa bile şartname sapmasını müşteriye şeffaf biçimde bildirmeyi zorunlu kılar."
      }
    ]
  },
  {
    id: "challenger-columbia",
    number: "8.4",
    shortTitle: "8.4 Vaka Analizleri: Challenger & Columbia",
    title: "Havacılık ve Uzay Vaka Analizleri: Challenger (1986) ve Columbia (2003)",
    englishTitle: "Aerospace Ethics Case Studies: Challenger & Columbia Disasters",
    summary:
      "NASA'nın iki trajik uzay mekiği kazasının teknik mekanizmaları, yönetsel karar hataları ve ortak kök nedenleri.",
    whyLearn:
      "Challenger ve Columbia kazaları yalnızca teknik arızalar değildir; mühendis uyarılarının takvim ve bütçe baskısıyla bastırılmasının nasıl can kaybına yol açtığını gösteren havacılık tarihinin en önemli dersleridir.",
    examFocus: [
      "Challenger (1986): 1977'den beri bilinen SRB O-ring contası kusuru, soğuk hava uyarısının yöneticilerce reddi, Rogers Komisyonu.",
      "Columbia (2003): Dış tank yalıtım köpüğünün sol kanat hücum kenarında delik açması, atmosfere dönüşte aşırı ısınmış hava girişi, görüntüleme taleplerinin iptali.",
      "İki kazanın ortak kök nedenleri (Haghighattalab vd., 2018)."
    ],
    terms: [
      {
        term: "SRB O-Ring",
        meaning: "Katı yakıtlı itici roket (Solid Rocket Booster) segmentleri arasındaki sızdırmazlık contası; düşük sıcaklıkta esnekliğini kaybeder."
      },
      {
        term: "Rogers Commission",
        meaning: "1986 Challenger kazasını soruşturan ve NASA'nın organizasyon kültürü ile karar alma süreçlerini eleştiren komisyon."
      },
      {
        term: "Leading-Edge Thermal Breach",
        meaning: "Columbia'da sol kanat hücum kenarına çarpan yalıtım köpüğünün ısı kalkanında delik açması ve dönüşte aşırı sıcak gazın içeri girmesi."
      }
    ],
    blocks: [
      {
        type: "concept",
        title: "Challenger Uzay Mekiği Kazası (1986)",
        paragraphs: [
          "1986'daki Challenger faciasında **7 mürettebat** yaşamını yitirdi. Kazayı soruşturan **Rogers Komisyonu**, NASA'nın organizasyon kültürünü ve karar alma mekanizmasını ağır biçimde eleştirdi.",
          "Test verileri aslında **1977'den beri** katı yakıtlı itici roketlerdeki (SRB) **O-ring sızdırmazlık contalarında** potansiyel olarak ölümcül bir tasarım kusuru olduğunu gösteriyordu; ancak ne NASA ne de üretici firma bu kusuru giderdi. Fırlatma sabahı soğuk havanın riskine dair mühendis uyarıları yöneticiler tarafından görmezden gelindi ve kritik teknik endişeler üst kademelere raporlanmadı."
        ]
      },
      {
        type: "concept",
        title: "Columbia Uzay Mekiği Kazası (2003)",
        paragraphs: [
          "2003'teki Columbia kazasında da **7 astronot** hayatını kaybetti. Fırlatma sırasında dış yakıt tankından kopan bir parça **yalıtım köpüğü (insulating foam)** sol kanada çarparak **hücum kenarı panelinde (leading-edge panel)** bir delik açtı.",
          "Yörüngedeyken hasarın uydu/teleskop ile görüntülenmesi yönündeki talepler iptal edildi ve risk küçümsendi. Atmosfere dönüş (re-entry) sırasında aşırı ısınmış hava bu delikten kanat içine girerek yapısal hasara ve mekiğin parçalanmasına yol açtı. Tıpkı Challenger'da olduğu gibi **takvim baskısı güvenliğin önüne geçti**."
        ]
      },
      {
        type: "compare",
        title: "Challenger (1986) vs. Columbia (2003) Karşılaştırması",
        columns: ["Ölçüt", "Challenger (1986)", "Columbia (2003)"],
        rows: [
          ["Can Kaybı", "7 mürettebat", "7 astronot"],
          [
            "Teknik Arıza",
            "SRB O-ring sızdırmazlık contalarının soğuk havada görevini yapamaması",
            "Dış tank yalıtım köpüğünün sol kanat hücum kenarında delik açması → dönüşte aşırı ısınmış hava girişi"
          ],
          [
            "Yönetsel Hata",
            "1977'den beri bilinen kusurun giderilmemesi; soğuk hava uyarılarının dikkate alınmaması",
            "Riskin küçümsenmesi; hasar görüntüleme taleplerinin iptali; takvimin güvenliğin önüne konması"
          ],
          [
            "Etik Ders",
            "Kamu ve mürettebat güvenliği (NSPE İlke 1) organizasyon baskısına feda edilemez.",
            "Belirsizliği ve mühendis uyarılarını gizlemek veya küçümsemek felakete yol açar."
          ]
        ]
      },
      {
        type: "steps",
        title: "İki Kazanın Ortak Kök Nedenleri (Haghighattalab vd., 2018)",
        items: [
          {
            badge: "Yönetim",
            title: "Etik Dışı Üst Yönetim Karar Alma Süreci",
            detail: "Güvenlik kanıtı yerine fırlatma takvimini savunan yönetsel yaklaşım."
          },
          {
            badge: "Baskı",
            title: "Deneyimli Mühendis Uyarılarının Bastırılması",
            detail: "Kurumsal baskı altında teknik uzmanların itirazlarının göz ardı edilmesi."
          },
          {
            badge: "Kaynak",
            title: "Yüksek Bütçe ve Takvim Baskısı",
            detail: "Maliyet ve gecikme korkusunun mühendislik güvenlik marjlarının önüne geçmesi."
          },
          {
            badge: "Bürokrasi",
            title: "Kritik Veriyi Engelleyen Bürokratik Yapı",
            detail: "Hayati teknik bulguların karar vericilere ulaşmasını yavaşlatan veya kesen hiyerarşi."
          }
        ]
      },
      {
        type: "checkpoint",
        id: "chk-columbia-cause",
        prompt: "Columbia (2003) faciasının teknik tetikleyicisi aşağıdakilerden hangisidir?",
        options: [
          "Soğuk havada sertleşen SRB O-ring contalarının yakıt sızdırması",
          "Dış tanktan kopan yalıtım köpüğünün sol kanat hücum kenarında delik açması ve dönüşte aşırı sıcak havanın içeri girmesi",
          "Ana motor türbin kanatçıklarının kalkışta kırılması",
          "Yakıt pompasındaki yazılım birimi dönüşüm hatası"
        ],
        correctIndex: 1,
        explanation:
          "O-ring contası Challenger (1986) kazasına aittir. Columbia (2003) kazasında dış tanktan kopan yalıtım köpüğü sol kanat hücum kenarında delik açmış, atmosfere dönüşte aşırı ısınmış hava yapısal parçalanmaya neden olmuştur."
      }
    ]
  },
  {
    id: "student-ethics-gtu",
    number: "8.5",
    shortTitle: "8.5 Akademik Dürüstlük ve GTÜ Politikası",
    title: "Mühendislik Öğrencisi Olarak Etik ve GTÜ Akademik Dürüstlük",
    englishTitle: "Student Ethics, Academic Integrity, Plagiarism & GTU AI Policy",
    summary:
      "GTÜ Etik İlkeleri, kopya türleri, takım çalışması vs. beleşçilik (free-riding), intihal kuralları ve GTÜ Yapay Zekâ Politikası.",
    whyLearn:
      "Etik davranış mezuniyetten sonra başlamaz; üniversite sıralarında edinilir. Akademik dürüstlük ihlalleri yalnızca dürüst arkadaşlarına zarar vermez, GTÜ diplomasının tüm mezunlar için güvenilirliğini de zedeler.",
    examFocus: [
      "GTÜ Akademik Dürüstlük Politikasının 4 temel öğrenci sorumluluğu.",
      "Takım çalışması (Teamwork) ile beleşçilik (Free-Riding) arasındaki fark.",
      "5 kopya türü: Copying, Unauthorized Sources, Altering Grades, Surrogate Cheating, Plagiarism.",
      "İntihal (Plagiarism) tuzağı: Cümleyi kendi kelimelerinle değiştirip kaynak göstermemek yine intihaldir!",
      "GTÜ Yapay Zekâ Politikası: İzin, şeffaf beyan ve AI hatalarından öğrencinin sorumlu olması."
    ],
    terms: [
      {
        term: "Free-Riding",
        meaning: "Grup projesinde kendi görevini yapmayıp diğer üyelerin emeğinden yararlanmak — bir kopya türüdür."
      },
      {
        term: "Surrogate Cheating",
        meaning: "Ödevini veya sınavını başkasına yaptırmak YA DA başkasının yerine ödev/sınav yapmak."
      },
      {
        term: "Plagiarism",
        meaning: "Başkasının sözlerini, şekillerini, verilerini, tablolarını veya fikirlerini kaynak göstermeden kendi eseri gibi sunmak."
      }
    ],
    blocks: [
      {
        type: "steps",
        title: "GTÜ Akademik Dürüstlük Politikası — 4 Temel Sorumluluk",
        items: [
          {
            badge: "1 · Kurallar",
            title: "Ders, Sınav ve Ödev Kurallarını Bilmek ve Uymak",
            detail: "Gebze Teknik Üniversitesi Etik İlkeleri ve Etik Kurulu Yönergesi kapsamındaki kurallara eksiksiz uymak."
          },
          {
            badge: "2 · Yaptırımlar",
            title: "İhlallerin Sonuçlarını Bilmek",
            detail: "Akademik dürüstlük ihlallerinin disiplin ve not sonuçlarının farkında olmak."
          },
          {
            badge: "3 · İtiraz Hakkı",
            title: "İtiraz Haklarını ve Süreçlerini Bilmek",
            detail: "Bir suçlama veya karara karşı geçerli başvuru ve itiraz prosedürlerini tanımak."
          },
          {
            badge: "4 · Kültür",
            title: "Arkadaşlar Arasında Akademik Dürüstlüğü Teşvik Etmek",
            detail: "Yalnızca bireysel olarak değil, akran kültürü içinde de dürüst çalışmayı desteklemek."
          }
        ]
      },
      {
        type: "concept",
        title: "Kopya Neden Yanlıştır ve Takım Çalışmasıyla Farkı Nedir?",
        paragraphs: [
          "**Kopya (Cheating)**; dürüst olmayan, aldatıcı veya hileli yollarla not/kredi elde etmeye çalışmaktır. Kopya yalnızca yapan kişiyi etkilemez: dürüst çalışan öğrencilerin notlarını görece düşük gösterir; bu da **burs ve referans mektubu** gibi fırsatları kaybetmelerine yol açar.",
          "Aynı zamanda çok fazla öğrenci kopya çekerse **GTÜ'nün ve verdiği diplomaların güvenilirliği** çöker; diploma artık gerçek yetkinliğin kanıtı olmaktan çıkar ve bu durum hem sana hem de tüm mezun arkadaşlarına zarar verir.",
          "Önemli ayrım: Bir grup projesinde ortaklaşa **takım çalışması (teamwork)** yapmak kopya **değildir**. Ancak üzerine düşen görevi yapmayıp ekip arkadaşlarının emeğinden yararlanmak (**free-riding / beleşçilik**) açık bir kopya türüdür."
        ]
      },
      {
        type: "compare",
        title: "5 Temel Akademik Kopya Kategorisi",
        columns: ["Kategori", "Tanım ve Örnekler"],
        rows: [
          [
            "Kopyalama (Copying)",
            "Başkasının ödevini, kodunu veya yanıtını kendi çalışman gibi teslim etmek."
          ],
          [
            "Yetkisiz Kaynaklar (Unauthorized Sources)",
            "İzin verilmeyen eski sınav çözümleri, yasaklı yapay zekâ araçları veya sınav anında mesajlaşma kullanmak."
          ],
          [
            "Not Değiştirme (Altering Grades)",
            "Sınav kağıdı veya sistem üzerinde notu hileyle değiştirmeye çalışmak (örneğin CC → CB)."
          ],
          [
            "Vekil Kopya (Surrogate Cheating)",
            "Kendi ödevini/sınavını başkasına yaptırmak VEYA başkasının ödevini/sınavını onun yerine yapmak."
          ],
          [
            "İntihal (Plagiarism)",
            "Başkasının kelimelerini, şekillerini, verilerini, tablolarını veya fikirlerini atıf yapmadan kullanmak."
          ]
        ]
      },
      {
        type: "callout",
        tone: "warning",
        title: "İntihal (Plagiarism) Sınav Tuzağı",
        body: "Bir cümleyi **kendi kelimelerinle yeniden yazmak (paraphrasing)** ama kaynağı belirtmemek **hâlâ intihaldir!** Başkasının fikir, veri, tablo veya şeklini kullanıyorsan her zaman kaynak göster; birebir aynı ifadeyi alıyorsan mutlaka **tırnak işareti (\"...\")** ve atıf kullan."
      },
      {
        type: "callout",
        tone: "accent",
        title: "GTÜ Yapay Zekâ (AI) Kullanım Politikası",
        body: "Yapay zekâ araçlarını **yalnızca ders sorumlusunun izin verdiği** durumlarda kullan. Kullandığında bunu **açıkça beyan et ve nasıl kullandığını açıkla**. Unutma: **Teslim ettiğin her şeyden — yapay zekânın yaptığı hatalar dâhil — bizzat sen sorumlusun.**"
      },
      {
        type: "checkpoint",
        id: "chk-plagiarism-trap",
        prompt: "Aşağıdakilerden hangisi akademik dürüstlük açısından YANLIŞ (etik dışı) bir davranıştır?",
        options: [
          "Grup projesinde herkesin kendi görevini yapıp sonuçları ortak raporda birleştirmesi",
          "Bir makaleden alınan fikri kendi cümleleriyle yeniden yazıp kaynak belirtmemek",
          "Ders sorumlusunun izin verdiği ödevde AI kullanımını açıkça beyan edip çıktıyı doğrulamak",
          "Birebir alıntı yapılan cümleyi tırnak içine alıp kaynağını belirtmek"
        ],
        correctIndex: 1,
        explanation:
          "Bir başkasının fikrini kendi cümlelerinle yeniden yazsan bile kaynak göstermemek intihal (plagiarism) sayılır. Takım çalışması ve izinli/beyanlı AI kullanımı ise kurallara uygundur."
      }
    ]
  }
];

export const ETHICS_QUESTIONS: AeroQuestion[] = [
  // 8.1 Etik, Ahlak ve Hukuk Matrisi
  {
    id: "q-e1-best-for-everyone",
    sectionId: "ethics-morality-law",
    questionType: "Kavram & Matris",
    difficulty: "temel",
    prompt: "Bir kişinin davranışı hangi durumda en yüksek olasılıkla etik kabul edilir?",
    options: [
      "Kendi çıkarı için en avantajlı kararı verdiğinde",
      "Sonucu ne olursa olsun iyi niyetli davrandığında",
      "Herkes için en iyisini yaptığında",
      "Sadece yürürlükteki yasalara uyduğunda"
    ],
    correctIndex: 2,
    explanation:
      "Dersin temel ilkesine göre etik davranışın ölçütü 'herkes için en iyisini yapmak'tır (does what is best for everyone). Yasal olmak veya iyi niyet tek başına yeterli değildir."
  },
  {
    id: "q-e2-law-morality-matrix",
    sectionId: "ethics-morality-law",
    questionType: "Kavram & Matris",
    difficulty: "orta",
    prompt:
      "Hukuk–Ahlak 2×2 matrisine göre, 'yaralı birine yardım etmek için park yasak bölgesine park etmek' hangi kategoriye girer?",
    options: [
      "Yasal ve Ahlaki (Legal & Moral)",
      "Yasal ama Ahlaksız (Legal & Immoral)",
      "Yasadışı ama Ahlaki (Illegal & Moral)",
      "Yasadışı ve Ahlaksız (Illegal & Immoral)"
    ],
    correctIndex: 2,
    explanation:
      "Park yasağını ihlal ettiği için yasadışıdır (illegal), ancak yaralı bir insana yardım amacı taşıdığı için ahlakidir (moral). Bu örnek hukuk ile ahlakın birebir örtüşmediğini gösterir."
  },
  {
    id: "q-e3-legal-immoral",
    sectionId: "ethics-morality-law",
    questionType: "Kavram & Matris",
    difficulty: "temel",
    prompt:
      "Aşağıdakilerden hangisi 'Yasal ama Ahlaksız (Legal & Immoral)' kategorisine derste verilen tarihsel örnektir?",
    options: [
      "Bir uçağı güvenli olacak şekilde tasarlamak",
      "Amerikan İç Savaşı öncesinde ABD'de köle sahibi olmak",
      "Acil durumda park yasağını ihlal ederek yaralıya yardım etmek",
      "Masum bir insanı öldürmek"
    ],
    correctIndex: 1,
    explanation:
      "İç Savaş öncesi ABD'de kölelik yasalarla korunuyordu (legal), ancak temel insan haklarına ve ahlaka tamamen aykırıydı (immoral)."
  },

  // 8.2 Mühendislikte Etik ve Rol Sorumlulukları
  {
    id: "q-e4-engineering-dimensions",
    sectionId: "engineering-roles",
    questionType: "Kavram & Matris",
    difficulty: "temel",
    prompt: "Mühendislik etiğinin iki temel boyutu aşağıdakilerden hangisidir?",
    options: [
      "Maliyet düşürme ve hız optimizasyonu",
      "Sosyal sorumluluk ve bunu gerektiren mesleki sorumluluk",
      "Yalnızca şirket gizliliği ve rekabet üstünlüğü",
      "Bireysel özgürlük ve akademik başarı"
    ],
    correctIndex: 1,
    explanation:
      "Mühendislik etiği iki boyuta dayanır: Mühendisler sosyal olarak sorumlu olmalıdır ve sosyal sorumluluk, mesleki sorumluluğu (yetkin ve dürüst çalışmayı) gerektirir."
  },
  {
    id: "q-e5-engineer-role",
    sectionId: "engineering-roles",
    questionType: "Kavram & Matris",
    difficulty: "orta",
    prompt:
      "Rol sorumlulukları (role-responsibilities) çerçevesinde bir mühendisin temel mesleki rol sorumluluğu nedir?",
    options: [
      "İşverenin tüm taleplerini sorgulamadan yerine getirmek",
      "Kamu güvenliğini korumak; yetkin ve dürüst çalışmak",
      "Yalnızca yasal alt sınırları karşılamak",
      "Proje takvimini her koşulda korumak"
    ],
    correctIndex: 1,
    explanation:
      "Her rol kendi sorumluluğunu doğurur; mühendisin rol sorumluluğu kamu güvenliğini korumak, yetkin olduğu alanda ve dürüst biçimde çalışmaktır."
  },

  // 8.3 NSPE İlkeleri ve Müşteri İklemi
  {
    id: "q-e6-nspe-paramount",
    sectionId: "nspe-canons-dilemma",
    questionType: "NSPE & İlkeler",
    difficulty: "temel",
    prompt: "NSPE'nin 6 Temel İlkesine (Fundamental Canons) göre bir mühendisin her şeyin üstünde tutması gereken 1. ilke nedir?",
    options: [
      "İşverenin ticari sırlarını korumak",
      "Kamu güvenliğini, sağlığını ve refahını en üstte tutmak",
      "Yalnızca en düşük maliyetli tasarımı seçmek",
      "Tüm mühendislik dallarında hizmet verebilmek"
    ],
    correctIndex: 1,
    explanation:
      "NSPE 1. İlkesi (Paramountcy Clause): 'Hold paramount the safety, health, and welfare of the public' — kamu güvenliği, sağlığı ve refahı diğer tüm ticari veya kurumsal hedeflerin üzerindedir."
  },
  {
    id: "q-e7-bolts-dilemma",
    sectionId: "nspe-canons-dilemma",
    questionType: "Etik İkilem",
    difficulty: "sınav",
    prompt:
      "Şartnamede yalnızca Türkiye üretimi parçalar kullanılacağı belirtilmiştir. Alt yüklenici, işlevsel olarak tamamen özdeş ancak yabancı üretim cıvatalar göndermiştir ve proje acildir. Mühendis hangi iki NSPE ilkesi gereği müşteriye durumu bildirmelidir?",
    options: [
      "Yalnızca yetkinlik alanında çalışmak + Kamuoyuna nesnel açıklama yapmak",
      "Aldatıcı eylemlerden kaçınmak + Müşteriye sadık vekil (faithful agent/trustee) olarak hareket etmek",
      "Sadece yasalara uymak + Çevre sağlığını korumak",
      "Maliyet optimizasyonu + Takım çalışması"
    ],
    correctIndex: 1,
    explanation:
      "Yabancı cıvataları gizlice kullanmak müşteriyi aldatmak (İlke 5: Avoid deceptive acts) ve müşteriye sadık vekil olma yükümlülüğünü ihlal etmek (İlke 4: Faithful agents/trustees) anlamına gelir. Sorun müşteriye bildirilmeli ve karar ona bırakılmalıdır."
  },
  {
    id: "q-e8-why-code-of-ethics",
    sectionId: "nspe-canons-dilemma",
    questionType: "NSPE & İlkeler",
    difficulty: "sınav",
    prompt: "Mühendislerin bir etik koduna (Code of Ethics) uymasının temel nedeni aşağıdakilerden hangisidir?",
    options: [
      "Mühendislik maaşlarını ve unvanlarını artırmak",
      "Kamunun sorumlu mühendislerden ne bekleme hakkı olduğuna dair açık bir tanım sunması",
      "Mühendisleri her türlü hukuki davadan tamamen muaf tutması",
      "Şirketlerin pazarlama bütçesini azaltması"
    ],
    correctIndex: 1,
    explanation:
      "Etik kodunun temel işlevi, kamunun sorumlu mühendislerden ne bekleme hakkı olduğunu açık ve şeffaf biçimde tanımlamaktır."
  },

  // 8.4 Havacılık Vaka Analizleri: Challenger & Columbia
  {
    id: "q-e9-challenger-oring",
    sectionId: "challenger-columbia",
    questionType: "Vaka Analizi",
    difficulty: "sınav",
    prompt:
      "1986 Challenger kazasında Rogers Komisyonu'nun ortaya koyduğu temel teknik ve yönetsel başarısızlık nedir?",
    options: [
      "Dış tank köpüğünün kanatta delik açması ve uydu görüntüsünün iptali",
      "1977'den beri bilinen SRB O-ring conta kusurunun giderilmemesi ve soğuk hava uyarılarının yöneticilerce reddedilmesi",
      "Pilotların kalkış sırasında yanlış motor kolunu çekmesi",
      "Yakıt deposunun atmosfere dönüşte aşırı ısınması"
    ],
    correctIndex: 1,
    explanation:
      "Challenger kazasında 1977'den beri bilinen SRB O-ring conta kusuru çözülmemiş, fırlatma sabahı soğuk havaya dair mühendis uyarıları yöneticiler tarafından görmezden gelinmiştir."
  },
  {
    id: "q-e10-shared-root-causes",
    sectionId: "challenger-columbia",
    questionType: "Vaka Analizi",
    difficulty: "orta",
    prompt:
      "Haghighattalab vd. (2018) analizine göre Challenger ve Columbia kazalarının ortak kök nedenleri arasında hangisi YER ALMAZ?",
    options: [
      "Yüksek bütçe ve takvim baskısı",
      "Deneyimli mühendislerin uyarılarının kurumsal baskıyla göz ardı edilmesi",
      "Kritik verilerin karar vericilere ulaşmasını engelleyen bürokratik yapı",
      "Astronotların uçuş öncesi eğitim süresinin yetersiz olması"
    ],
    correctIndex: 3,
    explanation:
      "Her iki kazanın ortak kök nedenleri yönetsel ve kurumsaldır: etik dışı üst yönetim kararları, deneyimli mühendis uyarılarının bastırılması, yüksek bütçe/takvim baskısı ve kritik veriyi engelleyen bürokrasi."
  },

  // 8.5 Akademik Dürüstlük ve GTÜ Politikası
  {
    id: "q-e11-freeriding-surrogate",
    sectionId: "student-ethics-gtu",
    questionType: "Akademik Dürüstlük",
    difficulty: "orta",
    prompt:
      "Bir öğrencinin grup projesinde kendi görevini yapmayıp diğer arkadaşlarının emeğinden yararlanması hangi kavramla adlandırılır ve etik durumu nedir?",
    options: [
      "Teamwork (Takım çalışması) — tamamen yasaldır ve etiktir",
      "Free-riding (Beleşçilik) — bir kopya (cheating) türüdür",
      "Compliance — grup içi standart iş bölümüdür",
      "Paraphrasing — yalnızca kaynak gösterilmezse sorun olur"
    ],
    correctIndex: 1,
    explanation:
      "Ortaklaşa takım çalışması kopya değildir; ancak kendi görevini yapmayıp başkalarının emeğinden faydalanmak 'free-riding' (beleşçilik) olarak tanımlanır ve bir kopya türüdür."
  },
  {
    id: "q-e12-gtu-ai-plagiarism",
    sectionId: "student-ethics-gtu",
    questionType: "Akademik Dürüstlük",
    difficulty: "sınav",
    prompt:
      "GTÜ Akademik Dürüstlük ve Yapay Zekâ Politikasına göre aşağıdakilerden hangisi DOĞRUDUR?",
    options: [
      "Başkasının fikrini kendi kelimelerinle yeniden yazarsan kaynak göstermene gerek yoktur.",
      "Arkadaşının yerine ödevini yapmak (surrogate cheating) yalnızca not karşılığı yapılırsa kopya sayılır.",
      "Yapay zekâ yalnızca ders sorumlusunun izin verdiği yerlerde kullanılmalı, kullanım açıkça beyan edilmeli ve AI hatalarının sorumluluğu öğrenciye aittir.",
      "Kopya çekmek yalnızca kopya çeken öğrenciyi etkiler, dürüst öğrencilere veya üniversitenin itibarına zarar vermez."
    ],
    correctIndex: 2,
    explanation:
      "GTÜ Yapay Zekâ Politikasına göre AI sadece izin verilen yerlerde kullanılabilir, nasıl kullanıldığı açıkça beyan edilmelidir ve teslim edilen çalışmadaki AI hataları dâhil her şeyden öğrenci bizzat sorumludur."
  }
];

export const ETHICS_UNIT: AeroUnit = {
  id: "ethics",
  routeId: "ethics",
  number: ETHICS_META.unitNumber,
  title: ETHICS_META.unitTitle,
  englishTitle: "Engineering & Aviation Ethics",
  subtitle: ETHICS_META.unitSubtitle,
  courseCode: ETHICS_META.courseCode,
  instructor: ETHICS_META.instructor,
  sections: ETHICS_SECTIONS,
  questions: ETHICS_QUESTIONS
};
