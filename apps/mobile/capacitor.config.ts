import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Capacitor configuration packaging the unified @malik/ecosystem UI bundle
 * into native Android and iOS apps with zero duplicated UI code.
 */
const config: CapacitorConfig = {
  appId: "com.malik.ecosystem",
  appName: "Malik Ecosystem",
  webDir: "../ecosystem/dist",
  backgroundColor: "#141413",
  server: {
    // Uygulama üretimde https://localhost üzerinden sunulur; dev live-reload sunucusu
    // kullanılmadığı için server.cleartext: true gereksizdir ve kaldırılmıştır.
    // Yerel ağ HTTP politikası res/xml/network_security_config.xml ile yönetilir.
    androidScheme: "https"
  },
  android: {
    // https://localhost WebView içinden aynı Wi-Fi'daki PC'ye (Yerel Aktarım / http://<LAN-IP>:47831)
    // istek atabilmek için gereklidir; uygulama katmanında lanGuard.ts yalnızca özel LAN IP'lerine izin verir.
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: false
  },
  plugins: {
    CapacitorUpdater: {
      autoUpdate: false,
      statsUrl: "",
      autoDeleteFailed: true,
      autoDeletePrevious: true
    },
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ["google.com"]
    }
  }
};

export default config;
