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
    url: "https://malik-ecosystem.web.app",
    androidScheme: "https",
    cleartext: false
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false
  }
};

export default config;
