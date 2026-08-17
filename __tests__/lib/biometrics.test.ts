import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import {
  checkBiometricSupport,
  authenticateWithBiometrics,
  saveBiometricCredentials,
  loadBiometricCredentials,
  isBiometricLoginEnabled,
  setBiometricEnabledFlag,
  clearBiometricCredentials,
} from '@/lib/biometrics';

describe('Biometrics Service (lib/biometrics.ts)', () => {
  describe('checkBiometricSupport', () => {
    it('should detect Face ID when facial recognition is available and enrolled', async () => {
      (LocalAuthentication.hasHardwareAsync as jest.Mock).mockResolvedValueOnce(true);
      (LocalAuthentication.isEnrolledAsync as jest.Mock).mockResolvedValueOnce(true);
      (LocalAuthentication.supportedAuthenticationTypesAsync as jest.Mock).mockResolvedValueOnce([
        LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
      ]);

      const result = await checkBiometricSupport();
      expect(result).toEqual({
        supported: true,
        enrolled: true,
        type: 'Face ID',
      });
    });

    it('should detect Fingerprint / Touch ID when fingerprint authentication is supported', async () => {
      (LocalAuthentication.hasHardwareAsync as jest.Mock).mockResolvedValueOnce(true);
      (LocalAuthentication.isEnrolledAsync as jest.Mock).mockResolvedValueOnce(true);
      (LocalAuthentication.supportedAuthenticationTypesAsync as jest.Mock).mockResolvedValueOnce([
        LocalAuthentication.AuthenticationType.FINGERPRINT,
      ]);

      const result = await checkBiometricSupport();
      expect(result.supported).toBe(true);
      expect(result.enrolled).toBe(true);
      expect(['Touch ID', 'Fingerprint']).toContain(result.type);
    });

    it('should gracefully handle hardware without enrollment or errors', async () => {
      (LocalAuthentication.hasHardwareAsync as jest.Mock).mockRejectedValueOnce(
        new Error('Hardware failure')
      );

      const result = await checkBiometricSupport();
      expect(result).toEqual({
        supported: false,
        enrolled: false,
        type: 'Biometrics',
      });
    });
  });

  describe('authenticateWithBiometrics', () => {
    it('should return true on successful biometric scan', async () => {
      (LocalAuthentication.authenticateAsync as jest.Mock).mockResolvedValueOnce({
        success: true,
      });

      const success = await authenticateWithBiometrics('Verify transaction');
      expect(success).toBe(true);
      expect(LocalAuthentication.authenticateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          promptMessage: 'Verify transaction',
        })
      );
    });

    it('should return false on cancelled or failed scan', async () => {
      (LocalAuthentication.authenticateAsync as jest.Mock).mockResolvedValueOnce({
        success: false,
        error: 'user_cancel',
      });

      const success = await authenticateWithBiometrics('Verify transaction');
      expect(success).toBe(false);
    });

    it('should catch exceptions and return false', async () => {
      (LocalAuthentication.authenticateAsync as jest.Mock).mockRejectedValueOnce(
        new Error('Authentication failed')
      );

      const success = await authenticateWithBiometrics();
      expect(success).toBe(false);
    });
  });

  describe('SecureStore Biometric Credential Management', () => {
    it('should save and load biometric credentials correctly', async () => {
      await saveBiometricCredentials('user@example.com', 'SuperSecret123!');

      const credentials = await loadBiometricCredentials();
      expect(credentials).toEqual({
        email: 'user@example.com',
        password: 'SuperSecret123!',
      });

      const enabled = await isBiometricLoginEnabled();
      expect(enabled).toBe(true);
    });

    it('should return null if biometric login is not enabled in SecureStore', async () => {
      await SecureStore.setItemAsync('easi_biometric_email', 'user@example.com');
      await SecureStore.setItemAsync('easi_biometric_password', 'password');
      // Do NOT set easi_biometric_enabled to 'true'

      const credentials = await loadBiometricCredentials();
      expect(credentials).toBeNull();
    });

    it('should return null if credentials are incomplete', async () => {
      await SecureStore.setItemAsync('easi_biometric_enabled', 'true');
      await SecureStore.setItemAsync('easi_biometric_email', 'user@example.com');
      // password missing

      const credentials = await loadBiometricCredentials();
      expect(credentials).toBeNull();
    });

    it('should toggle enabled flag with setBiometricEnabledFlag', async () => {
      await setBiometricEnabledFlag(true);
      expect(await isBiometricLoginEnabled()).toBe(true);

      await setBiometricEnabledFlag(false);
      expect(await isBiometricLoginEnabled()).toBe(false);
    });

    it('should clear all stored biometric keys on clearBiometricCredentials', async () => {
      await saveBiometricCredentials('test@easi.ai', 'password');
      expect(await isBiometricLoginEnabled()).toBe(true);

      await clearBiometricCredentials();
      const loaded = await loadBiometricCredentials();
      expect(loaded).toBeNull();
      expect(await isBiometricLoginEnabled()).toBe(false);
    });
  });
});
