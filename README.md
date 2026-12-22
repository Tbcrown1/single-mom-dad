# Single Mom & Dad

A matchmaking community **only for Nigerian single moms and single dads**. This repository preserves the existing mobile-first JavaScript application and adds an Android packaging path using Capacitor. The same product can continue to be served as a website while also being packaged as an installable Android application.

## Current project status

- Existing frontend and demo backend are preserved.
- Android packaging is being introduced with Capacitor 8.
- The browser demo backend remains for development only. **Do not distribute a production APK or accept real users until the real backend is implemented, configured, and security-tested.**
- The Android wrapper is a native Android package whose current UI runs inside Android System WebView. It is not a full Kotlin/Jetpack Compose rewrite; this is deliberate to preserve the existing product and reduce migration risk.

## Run the web demo

Requires Node.js 22 or later:

```bash
npm install
npm start
```

Open `http://localhost:8080`.

## Android development (Windows)

Install:
- Node.js 22 or later
- Android Studio (Capacitor 8 requires Android Studio 2025.2.1 or later)
- Android SDK Platform 24 or later and Android SDK Build Tools
- Android Emulator (optional, for virtual-device testing)

Then, from the repository root in VS Code PowerShell:

```powershell
npm install
npm run android:add
npm run android:open
```

The first `android:add` command creates the native `android/` project. It is a one-time operation. After changing the web application, run:

```powershell
npm run android:sync
```

Run on a connected Android phone or emulator:

```powershell
npm run android:run
```

## Build output

For a local debug APK, open the generated Android project in Android Studio and choose **Build > Build Bundle(s) / APK(s) > Build APK(s)**, or run:

```powershell
cd android
.\gradlew.bat assembleDebug
```

The debug APK is for development/testing. A release APK must be signed with a protected release key. Never commit the keystore or passwords. Do not use a debug APK as a public production release.

## Android app identity

The initial application ID is `ng.singlemomdad.app`. The owner has approved this as the permanent Android application ID. Changing it after public distribution creates a different Android application.

## Backend and production gate

The current `src/js/config.js` uses `MODE: 'mock'`. Mock users, OTP, profiles, messages, calls, and browser storage are demonstrations, not real services. The app must not be advertised as a live dating service until:
1. The backend is deployed over HTTPS/WSS with real authentication and server-side authorization.
2. OTP delivery, sessions, profile/media storage, matching, chat, calls, reporting, blocking, and account deletion are implemented and tested.
3. Production configuration and Content Security Policy allow only the approved service origins.
4. Security, privacy, abuse-prevention, recovery, and Android device tests pass.

See `docs/API.md`, `docs/SECURITY.md`, `docs/OPERATIONS-CONSOLE.md`, `docs/DEPLOYMENT.md`, and `docs/ANDROID.md`. The moderation and security operations console is a separate hosted web product, not part of the member app.

## Android preview and VS Code

Use Android Studio's Device Manager to create an emulator, then run `npm run android:run`. VS Code can edit and sync the same project; Android Studio is still the supported place to manage the Android emulator and native Gradle project. VS Code's **Simple Browser** can preview the web version inside an editor tab, but it is not an Android emulator.

## Quality checks

```bash
npm run check
npm run build:web
```
