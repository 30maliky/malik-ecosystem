import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const rootPkg = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../package.json"), "utf8")
) as { version?: string };

export default defineConfig({
  base: "./",
  define: {
    __APP_VERSION__: JSON.stringify(process.env.VITE_OTA_VERSION || rootPkg.version || "1.0.0"),
    __OTA_BUILD_VERSION__: JSON.stringify(process.env.VITE_OTA_VERSION || rootPkg.version || "1.0.0")
  },
  plugins: [react()],
  resolve: {
    alias: [
      {
        find: /^@malik\/ui\/styles\.css$/,
        replacement: path.resolve(__dirname, "../../packages/ui/src/styles.css")
      },
      {
        find: /^@malik\/ui$/,
        replacement: path.resolve(__dirname, "../../packages/ui/src/index.ts")
      },
      {
        find: /^@malik\/shared$/,
        replacement: path.resolve(__dirname, "../../packages/shared/src/index.ts")
      }
    ]
  },
  // Single source of truth for brand logos at the monorepo root (assets/brand/)
  publicDir: path.resolve(__dirname, "../../assets/brand"),
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/react") || id.includes("node_modules/scheduler")) {
            return "vendor-react";
          }
          if (id.includes("node_modules/firebase") || id.includes("node_modules/@firebase")) {
            return "vendor-firebase";
          }
          if (id.includes("node_modules/@capacitor") || id.includes("node_modules/@capgo")) {
            return "vendor-capacitor";
          }
          return undefined;
        }
      }
    }
  },
  server: {
    host: true,
    port: 5173
  }
});
