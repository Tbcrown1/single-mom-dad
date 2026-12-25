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
// The native splash is a plain brand-green screen. Android cannot animate text there, so the
// animated wordmark in index.html takes over as soon as the web app starts.
const res = new URL('../android/app/src/main/res/', import.meta.url);
await mkdir(new URL('drawable/', res), { recursive: true });
const splash = `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#0E7C5A" />
</shape>
`;
await writeFile(new URL('smd_splash_background.xml', new URL('drawable/', res)), splash, 'utf8');

const stylesPath = new URL('../android/app/src/main/res/values/styles.xml', import.meta.url);
let styles = await readFile(stylesPath, 'utf8');
const launchStyle = /<style name="AppTheme\.NoActionBarLaunch"[^>]*>[\s\S]*?<\/style>/;
if (!launchStyle.test(styles)) {
  throw new Error('Expected AppTheme.NoActionBarLaunch in styles.xml; refusing to overwrite an unknown Android theme.');
}
styles = styles.replace(launchStyle, `<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:windowBackground">@drawable/smd_splash_background</item>
        <item name="windowSplashScreenBackground">#0E7C5A</item>
        <item name="windowSplashScreenAnimatedIcon">@android:color/transparent</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>`);
await writeFile(stylesPath, styles, 'utf8');

console.log('AndroidX physical Back handler and branded native splash screen applied.');
