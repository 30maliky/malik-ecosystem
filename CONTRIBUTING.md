# Geliştirme Notları

## Gereksinimler

- **Node.js 22+** (npm workspaces)
- Windows'ta PowerShell 5.1 kullanırken `npm` yerine `npm.cmd` ile çalıştırın.

## Kurulum ve Çalıştırma

```powershell
npm.cmd install
npm.cmd run dev          # Vite + Electron birlikte açılır
npm.cmd run dev:web      # Yalnızca arayüz (http://localhost:5173)
```

## Değişiklik Sonrası Kontrol

```powershell
npm.cmd run build        # shared -> ui -> ecosystem -> desktop
npm.cmd run typecheck    # 5/5 workspace
npm.cmd test             # Tüm birim testleri
```

`@malik/ui` veya `@malik/shared` tarafında dışa aktarılan TypeScript tiplerini değiştirdiyseniz, tam `typecheck` öncesi `npm.cmd run build --workspace=@malik/ui` çalıştırın.

## Dikkat Edilen Kurallar

- **Tasarım:** Gölge (`box-shadow`) yok, derinlik yalnızca yüzey tonları ve 1px kenarlıklarla verilir. Tek vurgu rengi `#FF9000`. İkonlar `lucide-react` üzerinden gelir, native `title` yerine `@malik/ui` `<Tooltip>` kullanılır.
- **Veri hijyeni:** `main` dalına büyük JSON veya medya dosyası eklenmez. Tarayıcıda `localStorage`/`sessionStorage`, Electron ana süreçte `spawnSync`/`execSync` kullanılmaz.
- **Commit dili:** Kısa ve anlaşılır Conventional Commits (`feat(...)`, `fix(...)`, `refactor(...)`, `security(...)`, `docs(...)`).
