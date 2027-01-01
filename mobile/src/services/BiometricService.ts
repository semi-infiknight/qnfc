/**
 * BiometricService — Phone-side biometric gate for NFC signing sessions.
 *
 * Before any signing tap, the phone requires biometric authentication
 * (Face ID / fingerprint / device PIN via expo-local-authentication).
 * The biometric result gates a short-lived session token that must be
 * presented to the card alongside the signing request.
 *
 * Defense: even if an attacker has the phone unlocked momentarily, they
 * cannot sign without the user's biometric. Combined with threshold signing,
 * this creates a 3-factor model: biometric + phone + card.
 */

import * as LocalAuthentication from 'expo-local-authentication';
import * as Crypto from 'expo-crypto';

export interface BiometricGateResult {
  success: boolean;
  sessionToken: string | null;
  expiresAt: number;
}

const SESSION_TTL_MS = 30_000; // 30-second signing window after biometric

export class BiometricService {
  private sessionToken: string | null = null;
  private expiresAt = 0;

  async isAvailable(): Promise<boolean> {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    return hasHardware && isEnrolled;
  }

  /**
   * Prompt biometric and return a session token valid for 30 seconds.
   * Returns null if biometric fails or is unavailable.
   */
  async authenticate(reason: string = 'Authorize Horqrux card signing'): Promise<BiometricGateResult> {
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: reason,
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
        fallbackLabel: 'Use device PIN',
      });

      if (!result.success) {
        return { success: false, sessionToken: null, expiresAt: 0 };
      }

      // Generate session token: HMAC of timestamp + random nonce
      const nonce = await Crypto.getRandomBytesAsync(16);
      const timestamp = Date.now();
      const tokenBytes = new Uint8Array([...nonce, ...new Uint8Array(8)]);
      const view = new DataView(tokenBytes.buffer);
      view.setBigUint64(16, BigInt(timestamp), false);
      const token = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        Buffer.from(tokenBytes).toString('hex')
      );

      this.sessionToken = token;
      this.expiresAt = timestamp + SESSION_TTL_MS;

      return { success: true, sessionToken: token, expiresAt: this.expiresAt };
    } catch (e) {
      return { success: false, sessionToken: null, expiresAt: 0 };
    }
  }

  /** Check if a valid (unexpired) biometric session exists. */
  hasValidSession(): boolean {
    return this.sessionToken !== null && Date.now() < this.expiresAt;
  }

  getSessionToken(): string | null {
    return this.hasValidSession() ? this.sessionToken : null;
  }

  clearSession() {
    this.sessionToken = null;
    this.expiresAt = 0;
  }
}

export const biometricService = new BiometricService();
