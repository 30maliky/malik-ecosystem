# Malik Ecosystem — Kişisel Masaüstü Ekosistemi & Tasarım Sistemi

Tek bir TypeScript + React çekirdeğini (`apps/ecosystem`) ve ortak `@malik/ui` bileşen kütüphanesini paylaşan, **%100 yerel**, sıfır gölgeli (`box-shadow: none`), katı 1px çerçeveli kişisel masaüstü ekosistemi.

---

## Proje Yapısı

```text
Malik/
├── packages/
│   ├── shared/          # Ekosistem IPC/veri kontratları ve açık/koyu tema paletleri
│   └── ui/              # Ortak UI bileşen kütüphanesi (30+ bileşen, OutlineTree, MathExpression/KaTeX, DataTable vb.)
├── apps/
│   ├── ecosystem/       # Ana arayüz (Hub + AppHost + otomatik keşfedilen Sayfa & Kod/Araç Hub'ları)
│   ├── desktop/         # Electron kabuğu (SQLite, canlı dosya izleyici, Edge TTS, yt-dlp/ffmpeg indirici, Windows makro motoru, Python köprüsü)
│   └── mobile/          # Capacitor Android/iOS kabuğu (hazır altyapı)
├── engines/
│   └── python/          # Polyglot Python arka plan motorları
└── assets/brand/        # Marka logoları, manifest, sw.js ve version.json
```

---

## Yerel Veri Dizini (`Documents\MalikEcosystem\`)

Tüm kullanıcı verisi ve uygulama veritabanları tek bir temiz ağaç altında izole tutulur (`localStorage` kullanılmaz):

```text
Documents/MalikEcosystem/
├── malik.db             # Yalnızca ekosistem tercihleri (tema, kısayollar, kenar çubuğu, yedek konumu)
└── hubs/
    ├── downloader/      # downloader.db (indirme geçmişi ve klasör tercihleri), tmp/ (geçici staging)
    ├── farsca/          # farsca.db, curriculum.json (canlı izlenir), audio-cache/
    ├── fizik/           # fizik.db, index.json, topics/, animations/, media/ (canlı izlenir)
    └── macro/           # macro.db (sol & sağ tık tuş/CPS tercihleri)
```

---

## Hızlı Başlangıç

```powershell
# Kurulum
npm install

# Masaüstü Ekosistemi (Vite + Electron birlikte açılır)
npm run dev

# Yalnızca tarayıcıda geliştirme (http://localhost:5173)
npm run dev:web

# Derleme, tip kontrolü ve testler
npm run build
npm run typecheck
npm test
```

---

## Hub Mimarisi (Otomatik Keşif)

`apps/ecosystem/src/apps/<hub-id>/manifest.tsx` dosyası `EcosystemAppDefinition` default export ettiğinde sistem Hub'ı otomatik keşfeder:

- **Sayfa Tabanlı Hub (`kind: "page"`, varsayılan):** `AppHost` içinde `Sidebar + Buzlu Cam Topbar + Sayfalar` olarak açılır ve arka planda `preloadPages()` ile sayfalarını ön-yükler (Farsça Stüdyosu, Fizik Stüdyosu, İndirme Stüdyosu, UI Kit, Ayarlar).
- **Kod / Araç Tabanlı Hub (`kind: "tool"`):** Mevcut ekrandan ayrılmadan yüzer kontrol modalı (`renderModal`) açar ve Hub kartı üzerinde `useToolStatus()` ile canlı durum gösterir (Fare Makrosu).

---

## Varsayılan Klavye Kısayolları

Tüm ekosistem, gezinme ve çalışma kısayolları **Ayarlar → Klavye Kısayolları** üzerinden özelleştirilebilir ve tüm uygulamada anında güncellenir:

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
