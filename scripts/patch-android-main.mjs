// Reapply the AndroidX Back dispatcher handler and branded launch screen after Capacitor add/sync.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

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

// Use a project-specific resource name to avoid the Capacitor plugin's drawable/splash.png.
// Android 12+ displays a centered system splash icon; older Android versions use
// the drawable layer-list. Keep the visual asset vector-based and resolution-independent.
const res = new URL('../android/app/src/main/res/', import.meta.url);
await mkdir(new URL('drawable/', res), { recursive: true });
const logo = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="288dp"
    android:height="288dp"
    android:viewportWidth="288"
    android:viewportHeight="288">
    <path android:fillColor="#F26B6B" android:pathData="M144,18A126,126 0,1 0,144 270A126,126 0,1 0,144 18Z"/>
    <path android:fillColor="#FFFFFFFF" android:pathData="M144,215C131,204 82,170 82,127C82,104 99,88 120,88C132,88 141,94 144,105C147,94 156,88 168,88C189,88 206,104 206,127C206,170 157,204 144,215Z"/>
    <path android:fillColor="#F26B6B" android:pathData="M119,112A10,10 0,1 0,119 132A10,10 0,1 0,119 112Z"/>
    <path android:fillColor="#F26B6B" android:pathData="M169,112A10,10 0,1 0,169 132A10,10 0,1 0,169 112Z"/>
</vector>
`;
await writeFile(new URL('splash_logo.xml', new URL('drawable/', res)), logo, 'utf8');

const splash = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item>
        <shape android:shape="rectangle">
            <solid android:color="#FFF7F2" />
        </shape>
    </item>
    <item android:drawable="@drawable/splash_logo"
        android:width="144dp"
        android:height="144dp"
        android:gravity="center" />
</layer-list>
`;
await writeFile(new URL('smd_splash_background.xml', new URL('drawable/', res)), splash, 'utf8');

const stylesPath = new URL('../android/app/src/main/res/values/styles.xml', import.meta.url);
let styles = await readFile(stylesPath, 'utf8');
const launchStyle = /<style name="AppTheme\.NoActionBarLaunch"[^>]*>[\s\S]*?<\/style>/;
if (!launchStyle.test(styles)) {
  throw new Error('Expected AppTheme.NoActionBarLaunch in styles.xml; refusing to overwrite an unknown Android theme.');
}
styles = styles.replace(launchStyle, `<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">@drawable/smd_splash_background</item>
        <item name="android:windowSplashScreenBackground">#FFF7F2</item>
        <item name="android:windowSplashScreenAnimatedIcon">@drawable/splash_logo</item>
        <item name="android:windowSplashScreenAnimationDuration">250</item>
    </style>`);
await writeFile(stylesPath, styles, 'utf8');

console.log('AndroidX physical Back handler and branded native splash screen applied.');
