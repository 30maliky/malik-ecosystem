# Malik Ecosystem — Kişisel Çoklu-Platform Ekosistem & Tasarım Sistemi

Tek bir TypeScript + React çekirdeğini (`apps/ecosystem`) ve ortak `@malik/ui` bileşen kütüphanesini paylaşan, **Firebase Firestore** ile masaüstü (Windows/Electron) ve mobil (Android/Capacitor) arasında anlık senkronize çalışan, sıfır gölgeli (`box-shadow: none`), katı 1px çerçeveli kişisel ekosistem.

---

## Proje Yapısı

```text
Malik/
├── packages/
│   ├── shared/          # Ekosistem IPC/veri kontratları, açık/koyu tema paletleri ve SM-2 motoru
│   └── ui/              # Ortak UI bileşen kütüphanesi (30+ bileşen, MathExpression/KaTeX, DataTable, Modal vb.)
├── apps/
│   ├── ecosystem/       # Ana arayüz (Hub + AppHost + otomatik keşfedilen Sayfa & Araç Hub'ları)
│   ├── desktop/         # Electron kabuğu (yerel önbellek, canlı dosya izleyici, Edge TTS, yt-dlp/ffmpeg, makro, Python köprüsü)
│   └── mobile/          # Capacitor Android Super Shell v2 (yerel yt-dlp/ffmpeg, Drive REST v3, OTA + uygulama içi APK güncelleyici)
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

## Mobil OTA Güncelleme

`main` dalına push yapıldığında `.github/workflows/mobile-ota.yml` otomatik olarak yeni web paketini derler ve GitHub Releases `ota-latest` altına değişmez (`malik-ota-bundle-<sha>.zip`) paket + SHA-256 doğrulamalı `ota-manifest.json` yayınlar. Telefon yeni APK kurmadan açılışta tek dokunuşla güncellenir.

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
