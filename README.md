# Malik Ecosystem — Kişisel Çoklu-Platform Ekosistem & Tasarım Sistemi

Tek bir TypeScript + React çekirdeğini (`apps/ecosystem`) ve ortak `@malik/ui` bileşen kütüphanesini paylaşan, **Firebase Firestore** ile masaüstü (Windows/Electron) ve mobil (Android/Capacitor) arasında anlık senkronize çalışan, sıfır gölgeli (`box-shadow: none`), katı 1px çerçeveli kişisel ekosistem.

---

## Proje Yapısı

```text
Malik/
├── packages/
│   ├── shared/          # Ekosistem IPC/veri kontratları, açık/koyu tema paletleri ve SM-2 motoru
│   └── ui/              # Ortak UI bileşen kütüphanesi (30+ bileşen, CommandPalette, DataTable, Modal, useZodForm vb.)
├── apps/
│   ├── ecosystem/       # Ana arayüz (Hub + AppHost + otomatik keşfedilen Sayfa & Araç Hub'ları)
│   ├── desktop/         # Electron kabuğu (yerel SQLite önbellek, Edge TTS, yt-dlp/ffmpeg, LAN Drop, makro, Python köprüsü)
│   └── mobile/          # Capacitor Android Super Shell v4 (modüler native betik, NativeTtsPlugin, yt-dlp/ffmpeg, Drive REST v3, OTA + APK güncelleyici)
├── engines/
│   └── python/          # Polyglot Python arka plan motoru (fa-IR konuşma tanıma, sistem araçları)
└── assets/brand/        # Marka logoları, manifest, sw.js ve version.json
```

---

## Bulut Senkronizasyonu & Veri Mimarisi

Tüm veriler yalnızca Google oturumu ile **Firebase Firestore** altında yapılandırılmış koleksiyonlarda tutulur (`localStorage` / `sessionStorage` kullanılmaz):

```text
Firestore: users/{uid}/
├── hubs/                # Her hub'ın ilerleme ve çalışma kayıtları (farsca, gym, downloader, drop, macro)
├── settings/            # Ekosistem tercihleri (tema, kısayollar, kenar çubuğu, Farsça stüdyo, worker durumu)
├── content/             # Müfredat ve çalışma içerik paketleri
└── downloadQueue/       # Hızlı İndirici canlı iş kuyruğu
```

İndirilen tüm medya/dosyalar hem masaüstünde hem telefonda doğrudan **Google Drive → `İndirilenler`** klasörüne kaydedilir.

### Sıfır Statik Veri & CDN Mimarisi

Ana repoda büyük veri `.json` dosyaları veya ses klipleri tutulmaz:
- **Gym Kataloğu (6.554 egzersiz):** `30maliky/malik-ecosystem-data` CDN'inden (`jsDelivr` + `raw.githubusercontent`) çekilir ve **IndexedDB**'de `stale-while-revalidate` (SHA-256 doğrulamalı) olarak çevrimdışı önbelleklenir. Egzersiz videoları `30maliky/malik-gym-media` Hugging Face CDN'inden akıtılır.
- **Farsça Müfredatı & Sesler:** Müfredat **Firebase Firestore** (`users/{uid}/content/farsca`) + **IndexedDB** ile tüm cihazlarda çift yönlü senkronize edilir (sıfır kurulumda CDN'den otomatik seed). Telaffuz sesleri masaüstünde Edge Neural TTS, mobilde `NativeTtsPlugin` ile canlı üretilip cihaz önbelleğinde saklanır.

---

## Hızlı Başlangıç

```powershell
# Kurulum
npm.cmd install

# Masaüstü Ekosistemi (Vite + Electron birlikte açılır)
npm.cmd run dev

# Yalnızca tarayıcıda geliştirme (http://localhost:5173)
npm.cmd run dev:web

# Doğrulama ve üretim derlemesi
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

---

## Hub Mimarisi (Otomatik Keşif)

`apps/ecosystem/src/apps/<hub-id>/manifest.tsx` dosyası `EcosystemAppDefinition` default export ettiğinde sistem Hub'ı otomatik keşfeder:

- **Sayfa Tabanlı Hub (`kind: "page"`, varsayılan):** `AppHost` içinde `Sidebar + Topbar + Sayfalar` olarak açılır ve `preloadPages()` ile sayfalarını ön-yükler (Farsça Stüdyosu, Gym, UI Kit, Ayarlar).
- **Araç / Modal Hub (`kind: "tool"`):** Mevcut ekrandan ayrılmadan yüzer kontrol modalı (`renderModal`) açar ve Hub kartı üzerinde `useToolStatus()` ile canlı durum gösterir (Hızlı İndirici, Yerel Aktarım / Drop, Fare Makrosu).

---

## Birleşik OTA Güncelleme (PC & Mobil)

`main` dalına push yapıldığında `.github/workflows/mobile-ota.yml` otomatik olarak yeni arayüz paketini derler ve `ota-data` dalına SHA-256 doğrulamalı `ota/malik-ota-<semver>.zip` paketi ile merkezi `registry.json` kaydını yayınlar (`[skip-ota]` etiketiyle atlanabilir). Hem Windows masaüstü hem de Android telefon istemcisi yeni kurulum gerektirmeden açılışta güncellenir.

---

## Varsayılan Klavye Kısayolları

Tüm ekosistem, gezinme ve çalışma kısayolları **Ayarlar → Klavye Kısayolları** üzerinden özelleştirilebilir:

| Tuş | İşlev |
| --- | --- |
| `Ctrl + K` | Hızlı Komut Paleti |
| `Alt + H` | Ekosistem Ana Ekranına (Hub) dön |
| `Alt + 1..9` | Hub sırasına göre hızlı uygulama/araç aç |
| `Ctrl + ,` | Ekosistem Ayarları |
| `Ctrl + /` | Klavye Kısayolları penceresi |
| `Alt + U` | UI Kit (Tasarım Sistemi) |
| `K` | Açık / Koyu tema geçişi |
| `→` / `←` | Kenar çubuğunu aç / kapat |
| `/` | Aktif uygulamanın menüsünde hızlı arama |
| `↑` / `↓` | Aktif uygulamanın sayfaları arasında gezin |
| `Esc` | Aramayı temizle / açık pencereyi kapat / çalışma oturumunu bitir |

---

## Katkı, Güvenlik & Lisans

- Geliştirme ve katkı kuralları için [CONTRIBUTING.md](CONTRIBUTING.md)
- Güvenlik mimarisi ve bildirim süreci için [SECURITY.md](SECURITY.md)
- Lisans: [MIT License](LICENSE)
