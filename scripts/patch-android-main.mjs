// Reapply the AndroidX Back dispatcher handler after every Capacitor add/sync.
import { writeFile } from 'node:fs/promises';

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
console.log('AndroidX physical Back handler applied to MainActivity.java.');
