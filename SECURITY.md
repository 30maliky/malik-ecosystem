# Güvenlik Politikası (Security Policy)

## Güvenlik Mimarisi Özeti

Malik Ecosystem, kişisel çapraz-platform verilerini korumak için aşağıdaki katmanları uygular:

1. **Kimlik Doğrulama & Firestore İzolasyonu**
   - Giriş yalnızca Google OAuth üzerinden yapılır.
   - `firestore.rules` tüm kullanıcı koleksiyonlarını (`users/{userId}/**`) yalnızca kimliği doğrulanmış ilgili `request.auth.uid == userId` kullanıcısına sınırlar.
   - Uygulama içi tarayıcı deposu (`localStorage` / `sessionStorage`) kullanılmaz; çevrimdışı önbellek yalnızca IndexedDB / yerel SQLite katmanında tutulur.

2. **Masaüstü (Electron) Süreç & Yol Güvenliği**
   - Tüm dış dosya, klasör ve hub ID girdileri `apps/desktop/src/security.ts` (`sanitizeHubId`, `resolveSafeChildPath`) üzerinden platform-bağımsız (Windows/POSIX) yol doğrulamasından geçer.
   - Harici araç çağrıları (`yt-dlp`, `ffmpeg`, Python vb.) senkron kabuk çağrısı (`execSync`/`spawnSync`) olmadan asenkron yürütülür.
   - Yerel Aktarım (Drop) sunucusu yalnızca özel LAN IP aralıklarını kabul eder ve sabit zamanlı PIN doğrulaması (`crypto.timingSafeEqual`) kullanır.

3. **Mobil (Android / Capacitor) Ağ Güvenliği**
   - `network_security_config.xml` üretim alan adları (Google, Firebase, GitHub) için işletim sistemi düzeyinde HTTPS zorlar ve yalnızca sistem CA sertifikalarına güvenir.
   - Yerel Aktarım (Drop) HTTP istemcisi `lanGuard.ts` ile yalnızca RFC1918 / link-local / loopback LAN hedeflerine izin verir; dış ağ HTTP hedeflerini reddeder.
   - OTA paketleri SHA-256 manifest doğrulamasıyla dağıtılır.

## Güvenlik Açığı Bildirimi

Bir güvenlik zafiyeti tespit ederseniz, herkese açık bir GitHub Issue açmak yerine doğrudan depo sahibiyle GitHub Security Advisories (Private Vulnerability Reporting) üzerinden iletişime geçin.
