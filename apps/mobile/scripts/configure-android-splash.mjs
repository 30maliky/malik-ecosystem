import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const resDir = path.resolve(__dirname, "..", "android", "app", "src", "main", "res");

if (!fs.existsSync(resDir)) {
  console.error("[android-splash] Android res directory not found:", resDir);
  process.exit(1);
}

const drawableDir = path.join(resDir, "drawable");
const valuesDir = path.join(resDir, "values");
const valuesV31Dir = path.join(resDir, "values-v31");

fs.mkdirSync(drawableDir, { recursive: true });
fs.mkdirSync(valuesDir, { recursive: true });
fs.mkdirSync(valuesV31Dir, { recursive: true });

// 1. Solid dark launch surface matching our dark canvas (#141413)
fs.writeFileSync(
  path.join(drawableDir, "splash_blank.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#141413" />
</shape>
`,
  "utf8"
);

// 2. Transparent 1x1 icon so Android 12+ SplashScreen API never flashes a low-res bitmap icon
fs.writeFileSync(
  path.join(drawableDir, "splash_icon_transparent.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <size android:width="1dp" android:height="1dp" />
    <solid android:color="@android:color/transparent" />
</shape>
`,
  "utf8"
);

// 3. Patch base values/styles.xml so AppTheme.NoActionBarLaunch shows only the solid canvas
const baseStylesPath = path.join(valuesDir, "styles.xml");
if (fs.existsSync(baseStylesPath)) {
  let xml = fs.readFileSync(baseStylesPath, "utf8");
  xml = xml.replace(
    /<style name="AppTheme\.NoActionBarLaunch"[\s\S]*?<\/style>/,
    `<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">@drawable/splash_blank</item>
        <item name="android:windowBackground">@drawable/splash_blank</item>
        <item name="windowSplashScreenBackground">#141413</item>
        <item name="windowSplashScreenAnimatedIcon">@drawable/splash_icon_transparent</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>`
  );
  fs.writeFileSync(baseStylesPath, xml, "utf8");
}

// 4. Add values-v31/styles.xml specifically for Android 12+ (API 31+) native splash API
fs.writeFileSync(
  path.join(valuesV31Dir, "styles.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">@drawable/splash_blank</item>
        <item name="android:windowBackground">@drawable/splash_blank</item>
        <item name="windowSplashScreenBackground">#141413</item>
        <item name="android:windowSplashScreenBackground">#141413</item>
        <item name="windowSplashScreenAnimatedIcon">@drawable/splash_icon_transparent</item>
        <item name="android:windowSplashScreenAnimatedIcon">@drawable/splash_icon_transparent</item>
        <item name="windowSplashScreenAnimationDuration">0</item>
        <item name="android:windowSplashScreenAnimationDuration">0</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>
</resources>
`,
  "utf8"
);

console.log("[android-splash] Configured seamless #141413 Android launch surface (API <31 & API 31+).");
