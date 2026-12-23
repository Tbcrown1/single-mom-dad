import { Capacitor } from '@capacitor/core';
import { BiometricAuth, AndroidBiometryStrength } from '@aparajita/capacitor-biometric-auth';

const ENABLED_KEY = 'smd_biometric_app_lock';

export function isBiometricPlatform() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function isBiometricLockEnabled() {
  if (!isBiometricPlatform()) return false;
  try { return localStorage.getItem(ENABLED_KEY) === '1'; } catch { return false; }
}

export function disableBiometricLock() {
  try { localStorage.removeItem(ENABLED_KEY); } catch { /* private storage */ }
}

export async function authenticateBiometric() {
  if (!isBiometricPlatform()) throw new Error('Biometric unlock is available in the Android app only.');
  const availability = await BiometricAuth.checkBiometry();
  if (!availability.strongBiometryIsAvailable) {
    throw new Error('A strong biometric, such as an enrolled fingerprint, is not available for this app.');
  }
  await BiometricAuth.authenticate({
    reason: 'Unlock your Single Mom & Dad session.',
    cancelTitle: 'Cancel',
    allowDeviceCredential: false,
    androidTitle: 'Unlock Single Mom & Dad',
    androidSubtitle: 'Confirm your identity with your enrolled biometric',
    androidConfirmationRequired: false,
    androidBiometryStrength: AndroidBiometryStrength.strong,
  });
}

export async function enableBiometricLock() {
  try {
    await authenticateBiometric();
    // Store only the local preference. No biometric data, password, or session token is stored.
    localStorage.setItem(ENABLED_KEY, '1');
    return { enabled: true };
  } catch (error) {
    return { enabled: false, reason: error?.message || 'Biometric authentication was not completed.' };
  }
}
