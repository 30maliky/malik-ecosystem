import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const templatesDir = path.join(__dirname, "java");

/**
 * NativeDownloaderPlugin.java, NativeTtsPlugin.java ve MainActivity.java dosyalarını şablonlardan yazar.
 * @param {string} appDir - android/app dizini
 * @param {number} nativeShellVersion - gömülecek NATIVE_SHELL_VERSION değeri
 */
export function writeAndroidJavaSources(appDir, nativeShellVersion) {
  const javaPkgDir = path.join(appDir, "src", "main", "java", "com", "malik", "ecosystem");
  fs.mkdirSync(javaPkgDir, { recursive: true });

  const pluginTemplate = fs.readFileSync(
    path.join(templatesDir, "NativeDownloaderPlugin.java"),
    "utf8"
  );
  const pluginSource = pluginTemplate.replace(
    "__NATIVE_SHELL_VERSION__",
    String(nativeShellVersion)
  );
  fs.writeFileSync(path.join(javaPkgDir, "NativeDownloaderPlugin.java"), pluginSource, "utf8");

  const ttsTemplate = fs.readFileSync(
    path.join(templatesDir, "NativeTtsPlugin.java"),
    "utf8"
  );
  fs.writeFileSync(path.join(javaPkgDir, "NativeTtsPlugin.java"), ttsTemplate, "utf8");

  const mainActivityPath = path.join(javaPkgDir, "MainActivity.java");
  if (fs.existsSync(mainActivityPath)) {
    const mainActivityTemplate = fs.readFileSync(
      path.join(templatesDir, "MainActivity.java"),
      "utf8"
    );
    fs.writeFileSync(mainActivityPath, mainActivityTemplate, "utf8");
  }
}
