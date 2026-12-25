# Native Android splash screen

The Android app uses the native Capacitor 8 Splash Screen plugin and Android's system splash screen API.

## Visual design
The splash has two stages on the same cream background (`#FFF7F2`):

1. Native: a plain cream screen with a transparent icon, written by `scripts/patch-android-main.mjs` after Capacitor sync.
2. Web: the animated text branding in `index.html` and `src/css/styles.css`.

`src/js/app.js` hides the native splash when the app starts and keeps the text up for 2.2 seconds (0.6 seconds with reduced motion). The 1.4-second native auto-hide remains as a fallback. Launcher icons are copied from `resources/android-branding/`.

## Verification
The Android CI workflow runs the patch script after Capacitor sync and before Gradle assembly. Test cold start, warm start, dark/light app theme, and navigation after launch on physical Android devices. The native launch splash is independent of the optional biometric lock overlay.
