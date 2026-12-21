# Katkı & Geliştirme Rehberi (Contributing)

## Önkoşullar
- **Node.js** `>= 22.0.0` (npm workspaces)
- Windows geliştirmede PowerShell komutları için `npm.cmd` tercih edilir.

## Kurulum & Çalıştırma

```powershell
npm.cmd install
npm.cmd run dev          # Vite + Electron masaüstü birlikte
npm.cmd run dev:web      # Yalnızca web arayüzü (http://localhost:5173)
```

## Doğrulama (Her Değişiklik Öncesi)

```powershell
npm.cmd run typecheck    # 5/5 workspace (shared, ui, ecosystem, desktop, mobile)
npm.cmd test             # 5/5 workspace birim testleri
npm.cmd run build        # shared -> ui -> ecosystem -> desktop
```

> **Not:** `packages/ui/src/` altındaki `.ts`/`.tsx` değişikliklerinden sonra `@malik/ecosystem` derlemesinden önce `npm.cmd run build --workspace=@malik/ui` çalıştırılmalıdır.

## Temel Mühendislik Kuralları
- **Tasarım Sistemi:** Sıfır gölge (`box-shadow: none`), 1px hairline kenarlık (`--border`), tek vurgu rengi `#FF9000`, tüm ikonlar `lucide-react`, native `title` yerine `@malik/ui` `<Tooltip>`.
- **Sıfır Statik Veri & Medya:** Ana repoya büyük `.json` veri dosyası veya `.mp3`/`.mp4` medya gömülmez; referans veriler CDN (`30maliky/malik-ecosystem-data`) + IndexedDB, kullanıcı verileri Firestore üzerinden yönetilir.
- **Sıfır `localStorage` / `spawnSync`:** Ana uygulamada `localStorage`/`sessionStorage` ve Electron ana süreçte `spawnSync`/`execSync` kullanılmaz.
- **Commit Biçimi:** Conventional Commits (`feat(...)`, `fix(...)`, `refactor(...)`, `security(...)`, `test:`, `docs(...)`).
