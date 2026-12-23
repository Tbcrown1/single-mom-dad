# Android biometric app lock

## Scope

The Android app offers an optional local app lock using Android's system biometric prompt. It currently requires an enrolled **strong** biometric accepted by Android for app authentication. Weak face unlock is deliberately not accepted. The biometric prompt is provided by `@aparajita/capacitor-biometric-auth`, which supports Capacitor 8.

## Security boundaries

- Android owns biometric enrollment and matching. The app never receives or stores fingerprint images, face images, biometric templates, or other biometric samples.
- The only persisted value is a non-secret local preference indicating that the user opted into the app lock.
- The app lock is a local privacy/convenience gate for an already authenticated session. It is **not** account authentication, a replacement for phone OTP/password verification, a server-side authorization factor, or a cryptographic proof to the backend.
- No password, access token, refresh token, or biometric material is saved by this feature.
- The app asks for a strong biometric and does not silently fall back to a device PIN. If biometric authentication is unavailable or locked out, the user can leave the locked session and sign in again with their account credentials.
- The app locks when it returns from the background. The user can disable the feature from Settings after unlocking.

## Production follow-up

Before treating biometrics as a high-assurance authentication factor, bind a server-issued, revocable device credential to a hardware-backed Android Keystore key and require a BiometricPrompt `CryptoObject` operation to use that key. The server must verify a challenge response and apply normal session/device revocation rules. This first app-lock release intentionally does not claim that stronger capability.
