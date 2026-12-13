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
    androidScheme: "https",
    cleartext: false
  },
  android: {
    allowMixedContent: false,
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
