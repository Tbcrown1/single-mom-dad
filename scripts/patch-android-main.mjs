// Reapply the native Android Back handler after every Capacitor add/sync.
// The generated android/ directory is intentionally ignored by Git.
import { writeFile } from 'node:fs/promises';

const target = new URL('../android/app/src/main/java/ng/singlemomdad/app/MainActivity.java', import.meta.url);

const source = `package ng.singlemomdad.app;

import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onBackPressed() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView == null) {
            exitApp();
            return;
        }

        // Hash-based routes are managed by the web app, not reliably by
        // WebView.canGoBack(). Ask the router's browser history first.
        webView.evaluateJavascript(
            "(function(){var h=window.location.hash||'#/';" +
            "if(h==='#/'||h==='#'||window.history.length<=1)return false;" +
            "window.history.back();return true;})()",
            handled -> {
                if (!"true".equals(handled)) {
                    exitApp();
                }
            }
        );
    }

    private void exitApp() {
        super.onBackPressed();
    }
}
`;

await writeFile(target, source, 'utf8');
console.log('Native Android Back handler applied to MainActivity.java.');
