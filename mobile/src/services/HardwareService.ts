/**
 * HardwareService — detects which Horqrux hardware tier is tapped and
 * exposes its capability profile so the rest of the app adapts signing,
 * backup and UI accordingly. Detection logic lives in @horqrux/sdk
 * (sdk/src/hardware.ts) so third-party apps classify identically.
 */

import { nfcService } from './NfcService';
import {
  detectHardwareTier,
  HARDWARE_PROFILES,
  HardwareTier,
  HardwareCapabilities,
} from '../../../sdk/src/hardware';

export class HardwareService {
  private tier: HardwareTier = HardwareTier.PHONE_ONLY;

  get currentTier(): HardwareTier {
    return this.tier;
  }

  get capabilities(): HardwareCapabilities {
    return HARDWARE_PROFILES[this.tier];
  }

  async detect(): Promise<HardwareTier> {
    this.tier = await nfcService.withCard((transceive) => detectHardwareTier(transceive));
    return this.tier;
  }
}

export const hardwareService = new HardwareService();
