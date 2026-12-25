// Reapply Android Back navigation and approved branding after Capacitor add/sync.
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const target = new URL('../android/app/src/main/java/ng/singlemomdad/app/MainActivity.java', import.meta.url);

const source = `package ng.singlemomdad.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean backPressPending = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (backPressPending) {
                    return;
                }

                backPressPending = true;

                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) {
                    backPressPending = false;
                    finish();
                    return;
                }

                webView.evaluateJavascript(
                    "(function(){return window.__smdHandleBack ? window.__smdHandleBack() : false;})()",
                    handled -> runOnUiThread(() -> {
                        backPressPending = false;
                        if (!"true".equals(handled)) {
                            finish();
                        }
                    })
                );
            }
        });
    }
}
`;

await writeFile(target, source, 'utf8');

const res = new URL('../android/app/src/main/res/', import.meta.url);
const branding = new URL('../resources/android-branding/', import.meta.url);

const copyBrandAsset = async (relativePath) => {
  const sourceFile = new URL(relativePath, branding);
  const destinationFile = new URL(relativePath, res);

  await mkdir(new URL('.', destinationFile), { recursive: true });
  await copyFile(sourceFile, destinationFile);
};

// Restore approved adaptive launcher icon definitions.
const launcherFiles = [
  'mipmap-anydpi-v26/ic_launcher.xml',
  'mipmap-anydpi-v26/ic_launcher_round.xml',
  'values/ic_launcher_background.xml'
];

for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
  launcherFiles.push(
    `mipmap-${density}/ic_launcher.png`,
    `mipmap-${density}/ic_launcher_foreground.png`,
    `mipmap-${density}/ic_launcher_round.png`
  );
}

for (const file of launcherFiles) {
  await copyBrandAsset(file);
}

await mkdir(new URL('drawable/', res), { recursive: true });
await mkdir(new URL('drawable-nodpi/', res), { recursive: true });

const splash = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <solid android:color="#FFF7F2" />
</shape>
`;

await writeFile(
  new URL('smd_splash_background.xml', new URL('drawable/', res)),
  splash,
  'utf8'
);

// Transparent icon: Android 12+ shows no splash artwork.
const systemLogo = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="1dp"
    android:height="1dp"
    android:viewportWidth="1"
    android:viewportHeight="1">
    <path android:fillColor="#00FFFFFF" android:pathData="M0,0h1v1h-1z" />
</vector>
`;

await writeFile(
  new URL('smd_system_splash_logo.xml', new URL('drawable/', res)),
  systemLogo,
  'utf8'
);

// Remove obsolete splash artwork only; launcher assets are untouched.
for (const file of [
  new URL('splash_logo.xml', new URL('drawable/', res)),
  new URL('smd_splash_artwork.png', new URL('drawable-nodpi/', res)),
  new URL('smd_splash_system.png', new URL('drawable-nodpi/', res))
]) {
  await rm(file, { force: true });
}
const stylesPath = new URL('../android/app/src/main/res/values/styles.xml', import.meta.url);
let styles = await readFile(stylesPath, 'utf8');

const launchStyle = /<style name="AppTheme\.NoActionBarLaunch"[^>]*>[\s\S]*?<\/style>/;

if (!launchStyle.test(styles)) {
  throw new Error(
    'Expected AppTheme.NoActionBarLaunch in styles.xml; refusing to overwrite an unknown Android theme.'
  );
}

styles = styles.replace(launchStyle, `<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:windowBackground">@drawable/smd_splash_background</item>
        <item name="windowSplashScreenBackground">#FFF7F2</item>
        <item name="windowSplashScreenAnimatedIcon">@drawable/smd_system_splash_logo</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>`);

// The status and navigation bar areas take the app's page colour, in light and dark.
const appStyle = /(<style name="AppTheme\.NoActionBar"[^>]*>)/;
if (!appStyle.test(styles)) {
  throw new Error('Expected AppTheme.NoActionBar in styles.xml.');
}
if (!styles.includes('@color/smd_window_background')) {
  styles = styles.replace(appStyle, '$1\n        <item name="android:windowBackground">@color/smd_window_background</item>');
}
for (const [folder, colour] of [['values', '#FBF8F3'], ['values-night', '#101713']]) {
  await mkdir(new URL(`${folder}/`, res), { recursive: true });
  await writeFile(
    new URL(`${folder}/smd_colors.xml`, res),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="smd_window_background">${colour}</color>\n</resources>\n`,
    'utf8'
  );
}

await writeFile(stylesPath, styles, 'utf8');

console.log('AndroidX physical Back handler, approved launcher branding, and text-only splash configuration applied.');