import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { patchGradleFiles } from "./native/gradle.mjs";
import { writeAndroidJavaSources } from "./native/java.mjs";
import { patchAndroidManifest } from "./native/manifest.mjs";
import { writeAndroidXmlResources } from "./native/xml.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultAndroidDir = path.resolve(__dirname, "..", "android");

// Increment this integer ONLY when native Android shell capabilities change.
export const NATIVE_SHELL_VERSION = 5;

/**
 * Capacitor Android projesini Super Shell native yetenekleriyle yapılandırır.
 * @param {string} [androidDir] - Android proje dizini (varsayılan: apps/mobile/android)
 */
export function configureAndroidNative(androidDir = defaultAndroidDir) {
  const appDir = path.join(androidDir, "app");
  if (!fs.existsSync(appDir)) {
    throw new Error(`[android-native] Android app directory not found: ${appDir}`);
  }

  // 0. Gradle (minSdkVersion=24, ABI, signingConfigs, jniLibs, dependencies)
  patchGradleFiles(androidDir);

  // 1. XML kaynakları (FileProvider paths + network_security_config)
  writeAndroidXmlResources(appDir);

  // 2. AndroidManifest.xml (izinler, networkSecurityConfig, Share Target, FileProvider)
  patchAndroidManifest(appDir);

  // 3. Java kaynakları (NativeDownloaderPlugin + NativeTtsPlugin + MainActivity)
  writeAndroidJavaSources(appDir, NATIVE_SHELL_VERSION);

  console.log(
    `[android-native] Configured Super Shell v${NATIVE_SHELL_VERSION}: yt-dlp+ffmpeg, Drive v3, Native TTS, Clipboard, Haptics, Share Target, In-App APK Updater, networkSecurityConfig, and deterministic signingConfigs.`
  );
}

const isDirectRun =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  try {
    configureAndroidNative();
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
