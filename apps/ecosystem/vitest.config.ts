import path from "node:path";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify("0.1.0-test"),
    __OTA_BUILD_VERSION__: JSON.stringify("0.1.0-test")
  },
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
  test: {
    environment: "jsdom",
    setupFiles: ["./test/setup.ts"],
    include: ["test/**/*.test.{ts,tsx}"],
    globals: false
  }
});
