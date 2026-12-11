---
name: malik-ecosystem
description: >-
  Malik Ecosystem monorepo (packages/shared, packages/ui, apps/ecosystem,
  apps/desktop, apps/mobile) geliştirme, tasarım sistemi disiplini, yeni hub
  ekleme, Electron IPC ve derleme kuralları. Bu çalışma alanında herhangi bir
  UI, hub, servis veya masaüstü değişikliği yaparken bu skill'i izle.
---

# Malik Ecosystem — Mimari & Geliştirme Rehberi

## 1. Monorepo Yapısı ve Derleme Sırası
- `packages/shared` (`@malik/shared`): Paylaşımlı tip kontratları, tema paletleri ve SM-2 motoru (`src/sm2.ts`).
- `packages/ui` (`@malik/ui`): Paylaşımlı UI bileşen kütüphanesi (`src/styles.css` + `./dist/index.js`).
  - **KRİTİK KURAL:** `packages/ui/src/` altında herhangi bir `.ts`/`.tsx` dosyasını değiştirdikten sonra `@malik/ecosystem`'ı derlemeden önce **MUTLAKA `npm.cmd run build --workspace=@malik/ui`** çalıştır (CSS doğrudan `src/styles.css`'ten export edilir ama JS `dist/index.js`'ten okunur!).
- `apps/ecosystem` (`@malik/ecosystem`): Ana React + Vite uygulaması (Hub + `AppHost` + otomatik keşfedilen hub'lar).
- `apps/desktop` (`@malik/desktop`): Electron ana süreç ve preload köprüsü.
- `apps/mobile` (`@malik/mobile`): Capacitor mobil kabuk.

### Komutlar (Windows PowerShell 5.1)
- PowerShell 5.1'de `&&` yerine `;` ve `$LASTEXITCODE` kullan, `npm` yerine `npm.cmd` tercih et.
- Tam doğrulama:
  - `npm.cmd run typecheck` (5/5 workspace)
  - `npm.cmd test` (`@malik/shared` + `@malik/desktop` güvenlik testleri)
  - `npm.cmd run build` (sırayla `shared` → `ui` → `ecosystem` → `desktop`)
- **Electron Yeniden Başlatma Kuralı:**
  - Yalnızca `apps/ecosystem` veya `packages/ui` veya canlı JSON/HTML dosyaları değiştiyse açık `Malik Ecosystem` penceresini **yeniden başlatma** — kullanıcıya **`Ctrl+R`** basmasını söyle.
  - Yalnızca `apps/desktop/src/` (main/preload) değiştiğinde desktop build alıp yeniden başlatmak gerekir.

## 2. Değişmez Tasarım Sistemi Disiplini
- **Sıfır Gölge:** Hiçbir bileşende `box-shadow` kullanma (`box-shadow: none`). Derinlik yalnızca yüzey katmanları (`--canvas`, `--surface`, `--surface-elevated`) ve 1px hairline kenarlıklarla (`1px solid var(--border)`) verilir.
- **Katı Vurgu Rengi:** Tek vurgu rengi `#FF9000` (`--accent`, `--accent-soft`, `--accent-text`).
- **İkonlar:** Tüm UI ikonları `lucide-react` paketinden gelir (`svg.lucide { flex-shrink: 0; }` global kuralı aktiftir).
- **Tooltip & Overlay'ler:** Native HTML `title="..."` attribute'u kullanma (`<iframe>` hariç); `@malik/ui` içindeki `<Tooltip>` bileşenini kullan. `Select` ve `MultiSelect` açılır menüleri `createPortal(..., document.body)` kullanır.
- **Topbar & Modal Scroll:** Topbar buzlu cam (`backdrop-filter: blur(22px)`) ve yuvarlak butonludur; üstünde opak maske (`::before`) yoktur. Modallarda `useBodyScrollLock` kullanılır.

## 3. İki Tür Hub Mimarisi (Otomatik Keşif)
`apps/ecosystem/src/apps/<hub-id>/manifest.tsx` dosyası `EcosystemAppDefinition` default export ettiğinde sistem hub'ı otomatik keşfeder:
- **Sayfa Hub (`kind: "page"`, varsayılan):** `AppHost` içinde `Sidebar + Topbar + Sayfalar` olarak açılır. Sayfa geçişlerinde sıfır yanıp sönme için mutlaka `preloadPages()` tanımla.
- **Araç / Modal Hub (`kind: "tool"`):** Mevcut ekrandan ayrılmadan yüzer kontrol modalı (`renderModal`) açar ve Hub kartı üzerinde `useToolStatus()` ile canlı durum gösterir (ör. `macro`).

## 4. Veri, Güvenlik ve Performans Disiplini
- **Sıfır `localStorage` / `sessionStorage`:** Tüm kullanıcı verileri `C:\Users\Malik Yalçıntuna\Documents\MalikEcosystem\` altında SQLite (`malik.db` + yalnızca ihtiyacı olan hub'lar için lazy `hubs/<id>/<id>.db`) ile saklanır.
- **Sıfır `spawnSync` / `execSync`:** `apps/desktop/src/` altında tüm harici komut çağrıları (`yt-dlp`, `ffmpeg`, `uv`, `python`, PowerShell) asenkron (`execFile` / `spawn`) + uygun durumlarda bellek içi cache ile çalışır.
- **Path Güvenliği:** Tüm dış dosya ve hub ID girdileri `apps/desktop/src/security.ts` (`sanitizeHubId`, `resolveSafeChildPath`) üzerinden geçirilir.
