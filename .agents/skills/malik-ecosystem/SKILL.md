---
name: malik-ecosystem
description: >-
  Malik Ecosystem monorepo (packages/shared, packages/ui, apps/ecosystem,
  apps/desktop, apps/mobile) geliştirme, tasarım sistemi disiplini, yeni hub
  ekleme, Electron IPC, Firebase senkronizasyonu ve mobil OTA derleme kuralları.
  Bu çalışma alanında herhangi bir UI, hub, servis veya masaüstü değişikliği
  yaparken bu skill'i izle.
---

# Malik Ecosystem — Mimari & Geliştirme Rehberi

## 1. Monorepo Yapısı ve Derleme Sırası
- `packages/shared` (`@malik/shared`): Paylaşımlı tip kontratları, tema paletleri ve SM-2 motoru (`src/sm2.ts`).
- `packages/ui` (`@malik/ui`): Paylaşımlı UI bileşen kütüphanesi (`src/styles.css` + `./dist/index.js`).
  - **DERLEME KURALI:** Vite geliştirme sunucusu ve bundle'ı kaynak alias'ı ile `packages/ui/src` üzerinden anlık HMR destekler; ancak dışa aktarılan TypeScript imzalarını (`.d.ts`) değiştirdiğinde tam `typecheck` öncesi **`npm.cmd run build --workspace=@malik/ui`** çalıştır.
- `apps/ecosystem` (`@malik/ecosystem`): Ana React + Vite uygulaması (Hub + `AppHost` + otomatik keşfedilen hub'lar).
- `apps/desktop` (`@malik/desktop`): Electron ana süreç ve preload köprüsü (yerel SQLite önbellek, Edge TTS, yt-dlp/ffmpeg indirici, yerel LAN aktarım sunucusu, Windows makro motoru, Python köprüsü).
- `apps/mobile` (`@malik/mobile`): Capacitor Android kabuğu (`Super Shell v4` — modüler `scripts/native/` üretimi, yerel `yt-dlp`/`ffmpeg`, `NativeTtsPlugin` canlı Farsça TTS + disk önbelleği, Google Drive REST v3 yükleme, `network_security_config.xml`, Share Target, uygulama içi APK güncelleyici ve `@capgo/capacitor-updater` OTA).

### Komutlar (Windows PowerShell 5.1)
- PowerShell 5.1'de `&&` yerine `;` ve `$LASTEXITCODE` kullan, `npm` yerine `npm.cmd` tercih et.
- Tam doğrulama:
  - `npm.cmd run typecheck` (5/5 workspace)
  - `npm.cmd test` (5/5 workspace: `@malik/shared`, `@malik/desktop`, `@malik/ui`, `@malik/ecosystem`, `@malik/mobile`)
  - `npm.cmd run build` (sırayla `shared` → `ui` → `ecosystem` → `desktop`)
- **Birleşik OTA (PC & Mobil) & APK Kuralı:**
  - `main` dalına push yapıldığında `.github/workflows/mobile-ota.yml` otomatik olarak `ota-data` dalına SHA-256 doğrulamalı `ota/malik-ota-<semver>.zip` + `registry.json` yayınlar (`[skip-ota]` commit etiketiyle atlanabilir).
  - Kullanıcı açıkça istemedikçe **yeni APK üretme**; birden fazla değişiklik yaparken hepsini tek seferde birleştirip **tek OTA** olarak yayınla.
- **Electron Yeniden Başlatma:**
  - Masaüstü uygulamasını başlatmadan önce ortamdan miras alınan `ELECTRON_RUN_AS_NODE` değişkenini temizle (`Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue`).

## 2. Değişmez Tasarım Sistemi Disiplini
- **Sıfır Gölge:** Hiçbir bileşende `box-shadow` kullanma (`box-shadow: none`). Derinlik yalnızca yüzey katmanları (`--canvas`, `--surface`, `--surface-elevated`) ve 1px hairline kenarlıklarla (`1px solid var(--border)`) verilir.
- **Katı Vurgu Rengi:** Tek vurgu rengi `#FF9000` (`--accent`, `--accent-soft`, `--accent-text`).
- **İkonlar:** Tüm UI ikonları `lucide-react` paketinden gelir (`svg.lucide { flex-shrink: 0; }` global kuralı aktiftir).
- **Tooltip & Overlay'ler:** Native HTML `title="..."` attribute'u kullanma (`<iframe>` hariç); `@malik/ui` içindeki `<Tooltip>` bileşenini kullan. `Select` ve `MultiSelect` açılır menüleri `createPortal(..., document.body)` kullanır.
- **Modal & Drawer Scroll:** Modallarda ve mobil sidebar çekmecesinde `document.body.style.overflow` yerine `useBodyScrollLock` kullanılır.
- **Z-Index Hiyerarşisi:** Sticky barlar `40`, mobil sidebar çekmecesi `120`, modallar `160`, CommandPalette `170`, masaüstü titlebar `200`, toast bildirimleri `220/240` (masaüstünde titlebar altında hizalı).

## 3. İki Tür Hub Mimarisi (Otomatik Keşif)
`apps/ecosystem/src/apps/<hub-id>/manifest.tsx` dosyası `EcosystemAppDefinition` default export ettiğinde sistem hub'ı otomatik keşfeder:
- **Sayfa Hub (`kind: "page"`, varsayılan):** `AppHost` içinde `Sidebar + Topbar + Sayfalar` olarak açılır (Farsça Stüdyosu, Spor Stüdyosu). Hub'a özel ayarlar `renderSettingsPage` ile doğrudan modal içinde açılır. Sayfa geçişlerinde sıfır yanıp sönme için mutlaka `preloadPages()` tanımla.
- **Araç / Modal Hub (`kind: "tool"`):** Mevcut ekrandan ayrılmadan yüzer kontrol modalı (`renderModal`) açar ve Hub kartı üzerinde `useToolStatus()` ile canlı durum gösterir (Hızlı İndirici, Yerel Aktarım / Drop, Fare Makrosu).
- Masaüstüne özel hub'lar (`desktopOnly: true`) mobilde tamamen gizlenir.

## 4. Veri, Bulut Senkronizasyonu ve Güvenlik Disiplini
- **Firebase-Öncelikli Bulut Mimarisi:** Tüm kullanıcı verileri, çalışma ilerlemeleri ve tercihler Google oturumu ile Firebase Firestore altında (`users/{uid}/hubs/*`, `users/{uid}/settings/*`, `users/{uid}/downloadQueue/*`) saklanır; cihazda yalnızca çevrimdışı önbellek tutulur. Giriş yalnızca Google ile yapılır (e-posta/şifre yok).
- **Hızlı İndirici:** Hem PC'de hem telefonda tek linkle otomatik tür algılayarak (Video/Ses/Resim/Dosya) en iyi kalitede doğrudan cihaza kaydeder (Windows'ta `İndirilenler`, Android'de MediaStore `Movies/Malik`, `Pictures/Malik`, `Music/Malik`, `Download`).
- **Sıfır Statik Veri & Medya:** Ana `main` dalında statik veri `.json` (egzersiz kataloğu, müfredat) veya `.mp3` ses dosyası tutulmaz. Gym kataloğu (6.554 egzersiz) `30maliky/malik-ecosystem` (`data` dalı) CDN'inden çekilip IndexedDB'de (`cdnCache`, `stale-while-revalidate`) önbelleklenir; Gym videoları `30maliky/malik-gym-media` Hugging Face CDN'inden akar; Farsça müfredatı Firestore + IndexedDB'de tutulur (sıfır kurulumda `data` dalından otomatik seed); Farsça sesler PC'de Edge Neural TTS, mobilde `NativeTtsPlugin` ile canlı üretilip diskte önbelleklenir.
- **Sıfır `localStorage` / `sessionStorage`:** Ana uygulamada tarayıcı deposu kullanılmaz; tüm tercihler `ecosystemServices.db` + `cloudSync` üzerinden yönetilir.
- **Sıfır `spawnSync` / `execSync`:** `apps/desktop/src/` altında tüm harici komut çağrıları (`yt-dlp`, `ffmpeg`, `uv`, `python`, PowerShell) asenkron (`execFile` / `spawn`) çalışır.
- **Path Güvenliği:** Tüm dış dosya, klasör ve hub ID girdileri `apps/desktop/src/security.ts` (`sanitizeHubId`, `resolveSafeChildPath`) ve klasör doğrulaması üzerinden geçirilir.
