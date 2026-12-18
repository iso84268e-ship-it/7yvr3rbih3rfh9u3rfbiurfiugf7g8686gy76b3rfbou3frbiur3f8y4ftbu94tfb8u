import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const APP_ID = 'com.islamramadan.fareedhussein';

/**
 * Pure patcher for Capacitor's generated `android/app/build.gradle`.
 * Ensures:
 *  - `applicationId` stays locked forever to `com.islamramadan.fareedhussein`
 *  - `versionCode` strictly increases on every CI build (enabling in-place updates)
 *  - `versionName` tracks `package.json` version
 *  - Universal ABI support (32-bit armeabi-v7a, 64-bit arm64-v8a, x86, x86_64)
 *  - `multiDexEnabled true` for older/low-memory Android devices
 *  - V1 + V2 + V3 APK signing schemes for maximum compatibility (Android 6–16+)
 */
export function patchBuildGradle(gradleContent, options) {
  const {
    applicationId = APP_ID,
    versionCode,
    versionName,
    enableReleaseSigning = false,
    storeFilePath = 'release.keystore',
  } = options;

  if (!Number.isInteger(versionCode) || versionCode < 1) {
    throw new Error(`Invalid Android versionCode: ${versionCode}`);
  }
  const safeVersionName = String(versionName || '1.0.1').replace(/[^0-9A-Za-z._-]/g, '');

  let next = gradleContent;

  // Lock applicationId so updates always match the installed package
  if (/applicationId\s+["'][^"']+["']/.test(next)) {
    next = next.replace(
      /applicationId\s+["'][^"']+["']/,
      `applicationId "${applicationId}"`
    );
  }

  // Strictly monotonic versionCode (never resets to 1)
  if (/versionCode\s+\d+/.test(next)) {
    next = next.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  } else {
    next = next.replace(
      /(defaultConfig\s*\{)/,
      `$1\n        versionCode ${versionCode}`
    );
  }

  // Synced versionName
  if (/versionName\s+["'][^"']*["']/.test(next)) {
    next = next.replace(
      /versionName\s+["'][^"']*["']/,
      `versionName "${safeVersionName}"`
    );
  } else {
    next = next.replace(
      /(versionCode\s+\d+)/,
      `$1\n        versionName "${safeVersionName}"`
    );
  }

  // Broad device compatibility: MultiDex + Universal ABI filters (32-bit + 64-bit + x86)
  if (!next.includes('multiDexEnabled')) {
    next = next.replace(
      /(defaultConfig\s*\{)/,
      `$1\n        multiDexEnabled true`
    );
  }
  if (!next.includes('abiFilters')) {
    next = next.replace(
      /(defaultConfig\s*\{)/,
      `$1\n        ndk {\n            abiFilters 'armeabi-v7a', 'arm64-v8a', 'x86', 'x86_64'\n        }`
    );
  }
  if (!next.includes('splits {')) {
    next = next.replace(
      /(buildTypes\s*\{)/,
      `splits {\n        abi {\n            enable false\n        }\n    }\n\n    $1`
    );
  }
  if (!next.includes('useLegacyPackaging')) {
    next = next.replace(
      /(buildTypes\s*\{)/,
      `packaging {\n        jniLibs {\n            useLegacyPackaging true\n        }\n    }\n\n    $1`
    );
  }

  // Configure persistent release signing with V1+V2+V3 so ALL Android versions install updates seamlessly
  if (enableReleaseSigning) {
    const releaseConfigBody = `        release {
            def ksFile = file("${storeFilePath}")
            if (ksFile.exists() && System.getenv("KEYSTORE_PASS")) {
                storeFile ksFile
                storePassword System.getenv("KEYSTORE_PASS")
                keyAlias System.getenv("KEY_ALIAS")
                keyPassword System.getenv("KEY_PASS")
                enableV1Signing true
                enableV2Signing true
                enableV3Signing true
            }
        }`;

    if (!/signingConfigs\s*\{/.test(next)) {
      const signingBlock = `\n    signingConfigs {\n${releaseConfigBody}\n    }\n`;
      next = next.replace(/(buildTypes\s*\{)/, `${signingBlock}\n    $1`);
    } else if (!/signingConfigs\s*\{[\s\S]*?\brelease\s*\{/.test(next)) {
      next = next.replace(/(signingConfigs\s*\{)/, `$1\n${releaseConfigBody}`);
    }

    if (!/buildTypes\s*\{[\s\S]*?signingConfig\s+signingConfigs\.release/.test(next)) {
      const buildTypesIdx = next.search(/buildTypes\s*\{/);
      if (buildTypesIdx !== -1) {
        const before = next.slice(0, buildTypesIdx);
        const after = next.slice(buildTypesIdx).replace(
          /(release\s*\{)/,
          `$1\n            signingConfig signingConfigs.release`
        );
        next = before + after;
      }
    }
  }

  return next;
}

/**
 * Ensures maximum device compatibility in `android/variables.gradle`.
 * Avoids preview SDKs that break package installers on mainstream phones.
 */
export function patchVariablesGradle(varsContent) {
  let next = varsContent;
  next = next.replace(/compileSdkVersion\s*=\s*\d+/, 'compileSdkVersion = 37');
  next = next.replace(/targetSdkVersion\s*=\s*\d+/, 'targetSdkVersion = 35');
  return next;
}

/**
 * Ensures maximum hardware/storage compatibility in `AndroidManifest.xml`:
 *  - `android:installLocation="auto"` for low-storage phones
 *  - `android:allowBackup="true"` to keep user data across updates
 *  - Strips legacy `android:extractNativeLibs` (AGP 9 requires `packaging.jniLibs.useLegacyPackaging` in build.gradle)
 *  - Marks optional sensors/hardware as `required="false"` so budget phones aren't blocked
 */
export function patchAndroidManifest(manifestContent) {
  let next = manifestContent;

  if (!next.includes('android:installLocation=')) {
    next = next.replace(
      /<manifest\b/,
      '<manifest android:installLocation="auto"'
    );
  }

  if (next.includes('android:allowBackup="false"')) {
    next = next.replace('android:allowBackup="false"', 'android:allowBackup="true"');
  }

  next = next.replace(/\s+android:extractNativeLibs="[^"]*"/g, '');

  const optionalFeatures = [
    'android.hardware.sensor.compass',
    'android.hardware.location',
    'android.hardware.location.gps',
    'android.hardware.location.network',
    'android.hardware.touchscreen',
  ];
  const featureLines = optionalFeatures
    .filter((f) => !next.includes(`android:name="${f}"`))
    .map((f) => `    <uses-feature android:name="${f}" android:required="false" />`);

  if (featureLines.length > 0 && next.includes('</manifest>')) {
    next = next.replace('</manifest>', `${featureLines.join('\n')}\n</manifest>`);
  }

  return next;
}

export function computeVersionCode(env = process.env) {
  const explicit = Number(env.ANDROID_VERSION_CODE);
  if (Number.isInteger(explicit) && explicit > 1) return explicit;
  const runNumber = Number(env.GITHUB_RUN_NUMBER);
  if (Number.isInteger(runNumber) && runNumber > 0) return 1000 + runNumber;
  return 1001;
}

function main() {
  const root = process.cwd();
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const gradlePath = path.join(root, 'android/app/build.gradle');
  if (!fs.existsSync(gradlePath)) {
    throw new Error(`Missing ${gradlePath}. Run "npx cap add android" first.`);
  }

  const versionCode = computeVersionCode(process.env);
  const versionName = pkg.version || '1.0.1';
  const ksPath = path.join(root, 'android/app/release.keystore');
  const enableReleaseSigning = fs.existsSync(ksPath) && Boolean(process.env.KEYSTORE_PASS);

  const raw = fs.readFileSync(gradlePath, 'utf8');
  const updated = patchBuildGradle(raw, {
    applicationId: APP_ID,
    versionCode,
    versionName,
    enableReleaseSigning,
    storeFilePath: 'release.keystore',
  });
  fs.writeFileSync(gradlePath, updated, 'utf8');

  const varsPath = path.join(root, 'android/variables.gradle');
  if (fs.existsSync(varsPath)) {
    fs.writeFileSync(varsPath, patchVariablesGradle(fs.readFileSync(varsPath, 'utf8')), 'utf8');
  }

  const manifestPath = path.join(root, 'android/app/src/main/AndroidManifest.xml');
  if (fs.existsSync(manifestPath)) {
    fs.writeFileSync(
      manifestPath,
      patchAndroidManifest(fs.readFileSync(manifestPath, 'utf8')),
      'utf8'
    );
  }

  console.log(
    JSON.stringify({
      ok: true,
      applicationId: APP_ID,
      versionCode,
      versionName,
      universalAbi: true,
      releaseSigningConfigured: enableReleaseSigning,
    })
  );
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main();
}
