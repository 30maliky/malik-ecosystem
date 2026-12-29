# Malik Ecosystem

Günlük kullandığım araçları tek bir çatı altında toplamak için yazdığım, Windows (Electron) ve Android (Capacitor) üzerinde çalışan kişisel uygulama paketi. İki platform da aynı React/TypeScript çekirdeğini ve ortak `@malik/ui` bileşen setini paylaşıyor; veriler Google hesabı üzerinden Firebase Firestore ile anlık eşitleniyor.

Tasarım tarafında tek bir kural var: gölge yok (`box-shadow: none`), kalabalık yok. Derinliği yalnızca koyu yüzey katmanları, 1px kenarlıklar ve `#FF9000` vurgu rengi veriyor.

![Malik Ecosystem Ana Ekran](docs/assets/hub-overview.png)

---

## İçinde Neler Var?

Uygulama iki tür modülden oluşuyor: tam ekran çalışan stüdyolar ve ana ekrandan ayrılmadan açılan hızlı araçlar. Yeni bir modül eklemek için `apps/ecosystem/src/apps/<id>/manifest.tsx` oluşturmak yeterli, sistem otomatik olarak tanıyor.

### Farsça Stüdyosu

![Farsça Stüdyosu](docs/assets/farsca-studio.png)

Farsçayı hem kitap dili hem de Tahranca günlük konuşma diliyle birlikte çalışmak için yaptığım modül.

- 32 harflik alfabe ve dokunmatik/fare destekli yazım tahtası.
- SM-2 tabanlı aralıklı tekrar sistemi (geri alma desteğiyle).
- Harfleri dizerken kelimenin birleşmiş halini anlık gösteren kelime kurucu.
- Bilgisayarda Edge Neural TTS, telefonda yerel TTS eklentisiyle çevrimdışı önbellekli seslendirme.
- 16 kHz WAV kayıt alıp Farsça telaffuzu metinle karşılaştıran konuşma pratiği.

### Spor Stüdyosu

![Spor Stüdyosu](docs/assets/gym-studio.png)

Antrenman kayıtları, rutinler ve vücut ölçümlerini takip ettiğim modül.

- 6.554 egzersizlik çevrimdışı önbellekli katalog ve anlık arama.
- Odak modlu antrenman ekranı, set bazında RIR (yedek tekrar) girişi ve bir sonraki set için ağırlık artırma ipucu.
- Bar ağırlığına göre her iki tarafa takılacak plakaları hesaplayan Plaka Hesaplayıcı.
- Antrenman sırasında ekranın kapanmasını engelleyen Wake Lock ve timestamp tabanlı dinlenme sayacı.
- Anatomik kas haritası, 52 haftalık aktivite ısı haritası, 36 saat yarı ömürlü yorgunluk takibi ve gelişim fotoğrafları.

### Hızlı Araçlar

- **Hızlı İndirici:** Tek bağlantıdan video, ses, görsel veya dosya türünü kendisi algılayıp doğrudan cihazın `İndirilenler` klasörüne (Android'de MediaStore / Galeri) kaydeder.
- **Yerel Aktarım:** Aynı Wi-Fi üzerindeki bilgisayar ve telefon arasında internetsiz dosya ve metin aktarımı. IP yazmak, PIN girmek ya da QR okutmak yok; tek tıkla **Aktarımı Başlat** deyince iki cihaz kendi kendine eşleşir.
- **Fare Makrosu *(yalnızca Windows)*:** Sol ve sağ tık için ayrı ayrı `toggle`/`hold` modları, özelleştirilebilir CPS aralığı ve her an devreye giren global `F12` acil durdurma tuşu.

---

## Depo Yapısı

```text
Malik/
├── packages/
│   ├── shared/      # Ortak tipler, tema paletleri, SM-2 motoru ve medya çözümleyici
│   └── ui/          # Ortak arayüz bileşenleri (Modal, DataTable, CommandPalette, Form...)
├── apps/
│   ├── ecosystem/   # Ana React + Vite arayüzü ve tüm modüller
│   ├── desktop/     # Electron ana süreç (SQLite önbellek, TTS, STT, yt-dlp/ffmpeg, LAN Drop, Makro)
│   └── mobile/      # Capacitor Android kabuğu ve native Java eklentileri
├── assets/brand/    # Logolar, manifest ve Service Worker
└── firestore.rules  # Firestore erişim ve veri doğrulama kuralları
```

Ana `main` dalında büyük JSON dosyaları veya ses/video tutmuyorum. Egzersiz kataloğu `data` dalından çekilip IndexedDB'de önbellekleniyor, egzersiz videoları Hugging Face üzerinden akıyor, Farsça sesleri ise cihazda üretilip diskte saklanıyor.

---

## Kurulum ve Geliştirme

Gereksinim: **Node.js 22+**

```powershell
# Bağımlılıkları kur
npm.cmd install

# Bilgisayarda geliştirme modunda başlat (Vite + Electron)
npm.cmd run dev

# Derleme, tip kontrolü ve testler
npm.cmd run build
npm.cmd run typecheck
npm.cmd test
```

## Güncellemeler

Arayüzde sürüm numarası veya eski sürüm listesi tutmuyorum; üst çubukta yalnızca uygulamanın **Güncel** olup olmadığı görünür. `main` dalına yapılan güncellemeler GitHub Actions üzerinden tek bir SHA-256 doğrulamalı paket olarak `ota-data` dalına çıkar; hem Windows hem Android istemcisi yeniden kurulum gerekmeden güncellenir.

## Lisans

[MIT](LICENSE) — güvenlik detayları için [SECURITY.md](SECURITY.md), geliştirme notları için [CONTRIBUTING.md](CONTRIBUTING.md).
