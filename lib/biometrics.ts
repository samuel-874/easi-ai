import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const BIOMETRIC_EMAIL_KEY = 'easi_biometric_email';
const BIOMETRIC_PASSWORD_KEY = 'easi_biometric_password';
const BIOMETRIC_ENABLED_KEY = 'easi_biometric_enabled';

/**
 * Check if this device supports biometrics AND has biometrics enrolled.
 */
export async function checkBiometricSupport(): Promise<{
  supported: boolean;
  enrolled: boolean;
  type: string;
}> {
  const hasHardware = await LocalAuthentication.hasHardwareAsync();
  const isEnrolled = await LocalAuthentication.isEnrolledAsync();
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();

  const type = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)
    ? 'Face ID'
    : types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
    ? 'Fingerprint'
    : 'Biometrics';

  return { supported: hasHardware, enrolled: isEnrolled, type };
}

/**
 * Prompt the user with a biometric authentication dialog.
 * Returns true on success.
 */
export async function authenticateWithBiometrics(promptMessage = 'Verify your identity'): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    fallbackLabel: 'Use PIN',
    disableDeviceFallback: false,
    cancelLabel: 'Cancel',
  });
  return result.success;
}

/**
 * Save credentials to SecureStore so biometric login can retrieve them later.
 */
export async function saveBiometricCredentials(email: string, password: string): Promise<void> {
  await SecureStore.setItemAsync(BIOMETRIC_EMAIL_KEY, email);
  await SecureStore.setItemAsync(BIOMETRIC_PASSWORD_KEY, password);
  await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, 'true');
}

/**
 * Load stored credentials for biometric login.
 * Returns null if no credentials are saved.
 */
export async function loadBiometricCredentials(): Promise<{ email: string; password: string } | null> {
  const enabled = await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY);
  if (enabled !== 'true') return null;

  const email = await SecureStore.getItemAsync(BIOMETRIC_EMAIL_KEY);
  const password = await SecureStore.getItemAsync(BIOMETRIC_PASSWORD_KEY);

  if (!email || !password) return null;
  return { email, password };
}

/**
 * Check if biometric login is enabled for this device.
 */
export async function isBiometricLoginEnabled(): Promise<boolean> {
  const val = await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY);
  return val === 'true';
}

/**
 * Clear stored biometric credentials (e.g. on logout).
 */
export async function clearBiometricCredentials(): Promise<void> {
  await SecureStore.deleteItemAsync(BIOMETRIC_EMAIL_KEY);
  await SecureStore.deleteItemAsync(BIOMETRIC_PASSWORD_KEY);
  await SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY);
}
