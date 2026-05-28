import * as LocalAuthentication from 'expo-local-authentication';

export type BiometricType = 'fingerprint' | 'faceid' | 'iris' | 'none';

// ─── Check hardware support ───────────────────────────────────────────────────
export const isBiometricSupported = async (): Promise<boolean> => {
  return LocalAuthentication.hasHardwareAsync();
};

// ─── Check enrollment ─────────────────────────────────────────────────────────
export const isBiometricEnrolled = async (): Promise<boolean> => {
  return LocalAuthentication.isEnrolledAsync();
};

// ─── Get biometric type ───────────────────────────────────────────────────────
export const getBiometricType = async (): Promise<BiometricType> => {
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) return 'faceid';
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) return 'fingerprint';
  if (types.includes(LocalAuthentication.AuthenticationType.IRIS)) return 'iris';
  return 'none';
};

// ─── Authenticate ─────────────────────────────────────────────────────────────
export const authenticateWithBiometrics = async (
  promptMessage: string = 'Authenticate to access NexusERP'
): Promise<{ success: boolean; error?: string }> => {
  try {
    const supported = await isBiometricSupported();
    if (!supported) return { success: false, error: 'Biometric hardware not supported' };

    const enrolled = await isBiometricEnrolled();
    if (!enrolled) return { success: false, error: 'No biometrics enrolled' };

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Use Password',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });

    if (result.success) return { success: true };
    return { success: false, error: result.error };
  } catch (err) {
    return { success: false, error: String(err) };
  }
};

// ─── Check full availability ──────────────────────────────────────────────────
export const canUseBiometrics = async (): Promise<boolean> => {
  const supported = await isBiometricSupported();
  const enrolled = await isBiometricEnrolled();
  return supported && enrolled;
};
