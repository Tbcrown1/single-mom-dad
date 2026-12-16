# Android foundation — staged implementation

## Stage 1: package the existing product

This stage adds a Capacitor Android target while preserving the existing HTML, CSS, JavaScript routes, and visual identity.

- Capacitor 8.7.1 is pinned consistently across core, Android, and CLI.
- Node.js 22+ is required by Capacitor 8.
- `scripts/build-web.mjs` copies only the required app files into `www/`.
- `capacitor.config.json` defines the Android application ID and disallows mixed content.
- The Android GitHub Actions workflow generates the native Android project, runs the existing frontend quality check, and builds a debug APK.

Official platform requirements: https://capacitorjs.com/docs/v8/getting-started/environment-setup
Android platform guide: https://capacitorjs.com/docs/v8/android

## Stage 1 acceptance criteria

- Existing web app remains runnable using `npm start`.
- `npm run check` passes.
- `npm run build:web` produces the expected `www/index.html`, `www/src/`, and `www/public/`.
- Android CI successfully generates and compiles a debug APK.
- The APK is installed and smoke-tested on an emulator and a physical Android device before any public distribution.

## Explicit release blockers

- The app currently runs in mock mode. A debug APK is not a production service.
- No production signing key exists in the repository. Release signing must use protected secrets or a local protected keystore; never commit the keystore.
- The application ID `ng.singlemomdad.app` is provisional and must be confirmed before first public distribution.
- Camera, microphone, notifications, file/media handling, deep links, and Android back navigation require device-specific verification before release.
- Backend services must be implemented and verified independently before switching from mock to live mode.
