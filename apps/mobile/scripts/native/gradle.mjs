import fs from "node:fs";
import path from "node:path";

/**
 * variables.gradle ve app/build.gradle dosyalarını idempotent biçimde günceller:
 * - minSdkVersion 23 -> 24 (youtubedl-android 0.18.1 ve network_security_config.xml için)
 * - ABI filtreleri, deterministik debug signingConfigs, legacy jniLibs paketleme ve bağımlılıklar
 * @param {string} androidDir - android kök dizini
 */
export function patchGradleFiles(androidDir) {
  const variablesGradlePath = path.join(androidDir, "variables.gradle");
  if (fs.existsSync(variablesGradlePath)) {
    let vars = fs.readFileSync(variablesGradlePath, "utf8");
    vars = vars.replace(/minSdkVersion\s*=\s*2[0-3]/, "minSdkVersion = 24");
    fs.writeFileSync(variablesGradlePath, vars, "utf8");
  }

  const appBuildGradlePath = path.join(androidDir, "app", "build.gradle");
  if (!fs.existsSync(appBuildGradlePath)) return;

  let gradle = fs.readFileSync(appBuildGradlePath, "utf8");

  if (!gradle.includes("abiFilters")) {
    gradle = gradle.replace(
      /defaultConfig\s*\{/,
      `defaultConfig {\n        ndk {\n            abiFilters 'arm64-v8a', 'armeabi-v7a'\n        }`
    );
  }

  if (!gradle.includes("signingConfigs")) {
    gradle = gradle.replace(
      /buildTypes\s*\{/,
      `signingConfigs {
        debug {
            def persistentKeystore = file("\${System.getProperty('user.home')}/.android/malik-persistent.keystore")
            if (persistentKeystore.exists()) {
                storeFile persistentKeystore
                storePassword "android"
                keyAlias "androiddebugkey"
                keyPassword "android"
            }
        }
        release {
            def releaseKeystore = file("\${System.getProperty('user.home')}/.android/malik-release.keystore")
            def persistentKeystore = file("\${System.getProperty('user.home')}/.android/malik-persistent.keystore")
            if (releaseKeystore.exists() && System.getenv("ANDROID_RELEASE_STORE_PASSWORD")) {
                storeFile releaseKeystore
                storePassword System.getenv("ANDROID_RELEASE_STORE_PASSWORD")
                keyAlias System.getenv("ANDROID_RELEASE_KEY_ALIAS") ?: "malikrelease"
                keyPassword System.getenv("ANDROID_RELEASE_KEY_PASSWORD") ?: System.getenv("ANDROID_RELEASE_STORE_PASSWORD")
            } else if (persistentKeystore.exists()) {
                storeFile persistentKeystore
                storePassword "android"
                keyAlias "androiddebugkey"
                keyPassword "android"
            }
        }
    }
    buildTypes {`
    );
  }

  if (!gradle.includes("signingConfig signingConfigs.release")) {
    gradle = gradle.replace(
      /(buildTypes\s*\{\s*release\s*\{)/,
      `$1\n            signingConfig signingConfigs.release`
    );
  }

  if (!gradle.includes("useLegacyPackaging")) {
    gradle = gradle.replace(
      /android\s*\{/,
      `android {\n    packagingOptions {\n        jniLibs {\n            useLegacyPackaging = true\n        }\n    }`
    );
  }

  if (!gradle.includes("io.github.junkfood02.youtubedl-android:library")) {
    gradle = gradle.replace(
      /dependencies\s*\{/,
      `dependencies {\n    implementation "io.github.junkfood02.youtubedl-android:library:0.18.1"\n    implementation "io.github.junkfood02.youtubedl-android:ffmpeg:0.18.1"\n    implementation "com.google.android.gms:play-services-auth:21.3.0"`
    );
  }

  fs.writeFileSync(appBuildGradlePath, gradle, "utf8");
}
