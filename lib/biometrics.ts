import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const BIOMETRIC_EMAIL_KEY = 'easi_biometric_email';
const BIOMETRIC_PASSWORD_KEY = 'easi_biometric_password';
const BIOMETRIC_ENABLED_KEY = 'easi_biometric_enabled';
const BIOMETRIC_TRANSFER_PIN_KEY = 'easi_biometric_transfer_pin';

/**
 * Check if this device supports biometrics AND has biometrics enrolled.
 */
export async function checkBiometricSupport(): Promise<{
  supported: boolean;
  enrolled: boolean;
  type: string;
}> {
  try {
    console.log("[EXPO LOG][BIOMETRICS] Checking hardware and enrollment status...");
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();

    const type = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)
      ? 'Face ID'
      : types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
      ? (Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint')
      : types.includes(LocalAuthentication.AuthenticationType.IRIS)
      ? 'Iris'
      : 'Biometrics';

    console.log("[EXPO LOG][BIOMETRICS] Biometric support check result:", { supported: hasHardware, enrolled: isEnrolled, type });
    return { supported: hasHardware, enrolled: isEnrolled, type };
  } catch (err) {
    console.warn("[EXPO LOG][BIOMETRICS] Error during checkBiometricSupport:", err);
    return { supported: false, enrolled: false, type: 'Biometrics' };
  }
}

/**
 * Prompt the user with a biometric authentication dialog.
 * Returns true on success.
 */
export async function authenticateWithBiometrics(
  promptMessage = 'Verify your identity',
  disableDeviceFallback = false
): Promise<boolean> {
  try {
    console.log("[EXPO LOG][BIOMETRICS] Prompting biometric authentication with message:", promptMessage, "disableDeviceFallback:", disableDeviceFallback);
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: disableDeviceFallback ? '' : 'Use PIN',
      disableDeviceFallback,
      cancelLabel: 'Cancel',
    });
    console.log("[EXPO LOG][BIOMETRICS] Authentication result success:", result.success);
    return result.success;
  } catch (err) {
    console.warn("[EXPO LOG][BIOMETRICS] Error during authenticateWithBiometrics:", err);
    return false;
  }
}

/**
 * Save credentials to SecureStore so biometric login can retrieve them later.
 */
export async function saveBiometricCredentials(email: string, password: string): Promise<void> {
  console.log("[EXPO LOG][BIOMETRICS] Saving biometric credentials to SecureStore for email:", email);
  await SecureStore.setItemAsync(BIOMETRIC_EMAIL_KEY, email);
  await SecureStore.setItemAsync(BIOMETRIC_PASSWORD_KEY, password);
  await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, 'true');
}

/**
 * Load stored credentials for biometric login.
 * Returns null if no credentials are saved.
 */
export async function loadBiometricCredentials(): Promise<{ email: string; password: string } | null> {
  console.log("[EXPO LOG][BIOMETRICS] Loading biometric credentials from SecureStore...");
  const enabled = await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY);
  if (enabled !== 'true') {
    console.log("[EXPO LOG][BIOMETRICS] Biometrics not enabled on this device.");
    return null;
  }

  const email = await SecureStore.getItemAsync(BIOMETRIC_EMAIL_KEY);
  const password = await SecureStore.getItemAsync(BIOMETRIC_PASSWORD_KEY);

  if (!email || !password) {
    console.log("[EXPO LOG][BIOMETRICS] Missing stored email or password.");
    return null;
  }
  console.log("[EXPO LOG][BIOMETRICS] Loaded biometric credentials successfully.");
  return { email, password };
}

/**
 * Check if biometric login is enabled for this device.
 */
export async function isBiometricLoginEnabled(): Promise<boolean> {
  const val = await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY);
  return val === 'true';
}

export async function setBiometricEnabledFlag(enabled: boolean): Promise<void> {
  if (enabled) {
    await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, 'true');
  } else {
    await SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY);
  }
}

/**
 * Save the user's 6-digit transaction PIN securely for biometric transfer authorization.
 * This PIN is stored in SecureStore and only accessible after biometric verification.
 */
export async function saveTransferPin(pin: string): Promise<void> {
  console.log('[EXPO LOG][BIOMETRICS] Saving transfer PIN to SecureStore.');
  await SecureStore.setItemAsync(BIOMETRIC_TRANSFER_PIN_KEY, pin.trim());
}

/**
 * Load the stored transfer PIN from SecureStore.
 * Returns null if no PIN is stored.
 */
export async function loadTransferPin(): Promise<string | null> {
  try {
    const pin = await SecureStore.getItemAsync(BIOMETRIC_TRANSFER_PIN_KEY);
    if (pin && pin.trim().length === 6) {
      return pin.trim();
    }
    return null;
  } catch (err) {
    console.warn('[EXPO LOG][BIOMETRICS] Error loading transfer PIN:', err);
    return null;
  }
}

/**
 * Clear the stored transfer PIN from SecureStore.
 */
export async function clearTransferPin(): Promise<void> {
  console.log('[EXPO LOG][BIOMETRICS] Clearing transfer PIN from SecureStore.');
  await SecureStore.deleteItemAsync(BIOMETRIC_TRANSFER_PIN_KEY);
}

/**
 * Clear stored biometric credentials (e.g. on logout).
 */
export async function clearBiometricCredentials(): Promise<void> {
  console.log("[EXPO LOG][BIOMETRICS] Clearing biometric credentials from SecureStore.");
  await SecureStore.deleteItemAsync(BIOMETRIC_EMAIL_KEY);
  await SecureStore.deleteItemAsync(BIOMETRIC_PASSWORD_KEY);
  await SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY);
  await SecureStore.deleteItemAsync(BIOMETRIC_TRANSFER_PIN_KEY);
}
