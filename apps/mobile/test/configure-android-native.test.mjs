import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  NATIVE_SHELL_VERSION,
  configureAndroidNative
} from "../scripts/configure-android-native.mjs";

function createFakeAndroidProject() {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), "malik-android-native-test-"));
  const androidDir = path.join(rootDir, "android");
  const appDir = path.join(androidDir, "app");
  const mainDir = path.join(appDir, "src", "main");
  const javaPkgDir = path.join(mainDir, "java", "com", "malik", "ecosystem");

  fs.mkdirSync(javaPkgDir, { recursive: true });

  fs.writeFileSync(
    path.join(androidDir, "variables.gradle"),
    `ext {
    minSdkVersion = 23
    compileSdkVersion = 35
    targetSdkVersion = 35
}
`,
    "utf8"
  );

  fs.writeFileSync(
    path.join(appDir, "build.gradle"),
    `apply plugin: 'com.android.application'

android {
    namespace "com.malik.ecosystem"
    defaultConfig {
        applicationId "com.malik.ecosystem"
    }
    buildTypes {
        release {
            minifyEnabled false
        }
    }
}

dependencies {
    implementation project(':capacitor-android')
}
`,
    "utf8"
  );

  fs.writeFileSync(
    path.join(mainDir, "AndroidManifest.xml"),
    `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application
        android:allowBackup="true"
        android:usesCleartextTraffic="true"
        android:label="@string/app_name">
        <activity android:name=".MainActivity" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
    <uses-permission android:name="android.permission.INTERNET" />
</manifest>
`,
    "utf8"
  );

  fs.writeFileSync(
    path.join(javaPkgDir, "MainActivity.java"),
    `package com.malik.ecosystem;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {}
`,
    "utf8"
  );

  return { rootDir, androidDir, appDir, mainDir, javaPkgDir };
}

function readSnapshot(paths) {
  return Object.fromEntries(paths.map((p) => [p, fs.readFileSync(p, "utf8")]));
}

describe("configure-android-native", () => {
  it("exports NATIVE_SHELL_VERSION as 5", () => {
    assert.equal(Number.isInteger(NATIVE_SHELL_VERSION), true);
    assert.equal(NATIVE_SHELL_VERSION, 5);
  });

  it("configures Manifest, Gradle, XML, and Java files and is idempotent on second run", () => {
    const { rootDir, androidDir, appDir, mainDir, javaPkgDir } = createFakeAndroidProject();

    try {
      configureAndroidNative(androidDir);

      const variablesGradlePath = path.join(androidDir, "variables.gradle");
      const appBuildGradlePath = path.join(appDir, "build.gradle");
      const manifestPath = path.join(mainDir, "AndroidManifest.xml");
      const updatePathsXmlPath = path.join(mainDir, "res", "xml", "malik_update_paths.xml");
      const networkSecurityXmlPath = path.join(
        mainDir,
        "res",
        "xml",
        "network_security_config.xml"
      );
      const pluginJavaPath = path.join(javaPkgDir, "NativeDownloaderPlugin.java");
      const ttsPluginJavaPath = path.join(javaPkgDir, "NativeTtsPlugin.java");
      const mainActivityPath = path.join(javaPkgDir, "MainActivity.java");

      // 1. Gradle
      const varsGradle = fs.readFileSync(variablesGradlePath, "utf8");
      assert.match(varsGradle, /minSdkVersion = 24/);

      const buildGradle = fs.readFileSync(appBuildGradlePath, "utf8");
      assert.match(buildGradle, /abiFilters 'arm64-v8a', 'armeabi-v7a'/);
      assert.match(buildGradle, /signingConfigs\s*\{/);
      assert.match(buildGradle, /useLegacyPackaging = true/);
      assert.match(buildGradle, /io\.github\.junkfood02\.youtubedl-android:library:0\.18\.1/);
      assert.match(buildGradle, /io\.github\.junkfood02\.youtubedl-android:ffmpeg:0\.18\.1/);
      assert.match(buildGradle, /com\.google\.android\.gms:play-services-auth:21\.3\.0/);

      // 2. XML resources
      const updatePathsXml = fs.readFileSync(updatePathsXmlPath, "utf8");
      assert.match(updatePathsXml, /<cache-path name="apk_updates" path="apk_updates\/" \/>/);

      const networkSecurityXml = fs.readFileSync(networkSecurityXmlPath, "utf8");
      assert.match(networkSecurityXml, /<base-config cleartextTrafficPermitted="true">/);
      assert.match(networkSecurityXml, /<certificates src="system" \/>/);
      assert.match(networkSecurityXml, /<domain-config cleartextTrafficPermitted="false">/);
      assert.match(networkSecurityXml, /googleapis\.com/);
      assert.match(networkSecurityXml, /firebaseapp\.com/);
      assert.match(networkSecurityXml, /github\.com/);

      // 3. AndroidManifest.xml
      const manifest = fs.readFileSync(manifestPath, "utf8");
      assert.match(manifest, /android\.permission\.RECORD_AUDIO/);
      assert.match(manifest, /android\.permission\.MODIFY_AUDIO_SETTINGS/);
      assert.match(manifest, /android\.permission\.REQUEST_INSTALL_PACKAGES/);
      assert.match(manifest, /android\.permission\.VIBRATE/);
      assert.match(
        manifest,
        /android:networkSecurityConfig="@xml\/network_security_config"/
      );
      assert.doesNotMatch(manifest, /android:usesCleartextTraffic=/);
      assert.match(manifest, /android\.intent\.action\.SEND/);
      assert.match(manifest, /@xml\/malik_update_paths/);
      assert.match(manifest, /\$\{applicationId\}\.apkprovider/);

      // 4. Java sources
      const pluginJava = fs.readFileSync(pluginJavaPath, "utf8");
      assert.match(
        pluginJava,
        new RegExp(`NATIVE_SHELL_VERSION = ${NATIVE_SHELL_VERSION};`)
      );
      assert.doesNotMatch(pluginJava, /__NATIVE_SHELL_VERSION__/);
      assert.ok(pluginJava.includes('Pattern.compile("https?://\\\\S+")'));
      assert.ok(pluginJava.includes('quality.matches("\\\\d+")'));

      const ttsPluginJava = fs.readFileSync(ttsPluginJavaPath, "utf8");
      assert.match(ttsPluginJava, /@CapacitorPlugin\(name = "NativeTts"\)/);
      assert.match(ttsPluginJava, /public void synthesize\(PluginCall call\)/);
      assert.match(ttsPluginJava, /public void cacheInfo\(PluginCall call\)/);
      assert.match(ttsPluginJava, /public void clearCache\(PluginCall call\)/);

      const mainActivity = fs.readFileSync(mainActivityPath, "utf8");
      assert.match(mainActivity, /registerPlugin\(NativeDownloaderPlugin\.class\);/);
      assert.match(mainActivity, /registerPlugin\(NativeTtsPlugin\.class\);/);
      assert.match(mainActivity, /dispatchShareIntent/);

      // 5. Idempotency: second run must produce byte-for-byte identical outputs
      const trackedFiles = [
        variablesGradlePath,
        appBuildGradlePath,
        manifestPath,
        updatePathsXmlPath,
        networkSecurityXmlPath,
        pluginJavaPath,
        ttsPluginJavaPath,
        mainActivityPath
      ];
      const firstRunSnapshot = readSnapshot(trackedFiles);

      configureAndroidNative(androidDir);
      const secondRunSnapshot = readSnapshot(trackedFiles);

      assert.deepEqual(secondRunSnapshot, firstRunSnapshot);
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });

  it("throws when android app directory does not exist", () => {
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "malik-android-missing-"));
    try {
      assert.throws(() => configureAndroidNative(emptyDir), /Android app directory not found/);
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  });
});
