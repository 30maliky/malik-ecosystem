# Güvenlik

Bu depo kişisel kullanım için geliştirildi; yine de hem yerel cihazda hem de bulut tarafında verileri korumak için belirli kurallara bağlı kalıyorum.

## Hesap ve Bulut Verileri

- Giriş yalnızca Google hesabı üzerinden yapılır; şifre saklanmaz.
- [firestore.rules](firestore.rules) dosyası tüm koleksiyonları yalnızca doğrulanmış hesap sahibine (`uid` + doğrulanmış e-posta) açar; bunun dışındaki her yol kapalıdır.
- `hubs`, `settings`, `downloadQueue`, `content` ve `gymPhotos` alt koleksiyonlarının her biri için beklenen alanlar, tipler ve boyut sınırları (`gymPhotos` için doküman başına en fazla 900 KB) kural seviyesinde kontrol edilir.
- Uygulama kodunda `localStorage` veya `sessionStorage` kullanılmaz; çevrimdışı önbellek IndexedDB ve yerel SQLite üzerinden tutulur.

## Masaüstü (Windows / Electron)

- Pencereler `contextIsolation: true`, `nodeIntegration: false` ve `sandbox: true` ile açılır. `file:` protokolüne navigasyon kapalıdır, yalnızca aktif yerel port izinli tutulur.
- Dışarıdan gelen tüm dosya yolları ve hub kimlikleri [apps/desktop/src/security.ts](apps/desktop/src/security.ts) üzerinden geçer: dizin dışına taşma (`../`), Windows rezerve aygıt adları (`CON`, `NUL` vb.) ve UNC ağ paylaşımları (`\\host\share`) engellenir.
- Hızlı İndirici iç ağ ve loopback hedeflerine (`localhost`, `127.0.0.1`, `169.254.169.254`, özel IP aralıkları) istek atmaz.
- `yt-dlp`, `ffmpeg` ve PowerShell çağrıları senkron kabuk açmadan (`spawnSync`/`execSync` yok) asenkron çalışır.
- OTA paketleri yalnızca `30maliky/malik-ecosystem` deposundan HTTPS ile indirilir; yönlendirme sonrası son sunucu doğrulanır, SHA-256 kontrolü (`timingSafeEqual`), Zip Slip ve symlink denetimi yapılır. Yeni paket 8 saniye içinde açılmazsa uygulama otomatik olarak önceki sürüme döner.

## Yerel Aktarım (LAN Drop)

- Yerel sunucu her oturumda kriptografik rastgele 6 haneli anahtar (`crypto.randomInt`) üretir ve bunu sabit zamanlı karşılaştırma ile doğrular.
- IP başına hatalı deneme kilidi (5 deneme / 5 dk), en fazla 20 eşzamanlı SSE bağlantısı ve 2 GB dosya sınırı vardır.
- İstemci tarafındaki `lanGuard.ts` yalnızca yerel ağ (RFC1918 / link-local / loopback) adreslerine bağlanır. Aktarım yerel Wi-Fi üzerinden şifresiz HTTP ile yapıldığı için halka açık ağlarda kullanılmaması gerekir.

## Mobil (Android / Capacitor)

- `network_security_config.xml` Google, Firebase, GitHub, jsDelivr ve Hugging Face alan adlarını işletim sistemi seviyesinde HTTPS'e zorlar ve yalnızca sistem sertifikalarına güvenir.
- Uygulama içi APK güncelleyici yalnızca bu deponun resmi release adreslerini ve zorunlu SHA-256 doğrulamasını kabul eder.
- Yerel TTS eklentisi yalnızca `audio/` içerik türünü kabul eder ve 2 MB üst sınır uygular.

## Sorun Bildirimi

Bir güvenlik açığı fark ederseniz herkese açık Issue açmak yerine GitHub üzerinden **Private Vulnerability Reporting** (Security Advisories) kullanarak doğrudan bana ulaşabilirsiniz.
