/**
 * HardwareService — detects which Horqrux hardware tier is tapped and
 * exposes its capability profile so the rest of the app adapts signing,
 * backup and UI accordingly. Detection logic lives in @horqrux/sdk
 * (sdk/src/hardware.ts) so third-party apps classify identically.
 */

import { nfcService } from './NfcService';
import {
  detectStockChip,
  HARDWARE_PROFILES,
  STOCK_CHIPS,
  HardwareTier,
  HardwareCapabilities,
  StockChip,
} from '../../../sdk/src/hardware';

export class HardwareService {
  private tier: HardwareTier = HardwareTier.PHONE_ONLY;
  private chip: StockChip = STOCK_CHIPS['unknown'];

  get currentTier(): HardwareTier {
    return this.tier;
  }

  get currentChip(): StockChip {
    return this.chip;
  }

  get capabilities(): HardwareCapabilities {
    return HARDWARE_PROFILES[this.tier];
  }

  async detect(): Promise<HardwareTier> {
    this.chip = await nfcService.withCard((transceive) => detectStockChip(transceive));
    this.tier = this.chip.tier;
    return this.tier;
  }

  selectChip(chipId: keyof typeof STOCK_CHIPS): StockChip {
    this.chip = STOCK_CHIPS[chipId];
    this.tier = this.chip.tier;
    return this.chip;
  }
}

export const hardwareService = new HardwareService();
