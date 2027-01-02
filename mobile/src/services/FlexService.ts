/**
 * FlexService — resolves the full "flex config" for a session: transport,
 * chip, chain and signature scheme. Auto-detects what the phone and the
 * tapped card support, lets the user override any axis, and maps the
 * detected Solana network state to the right typed-signer scheme.
 */

import { nfcService } from './NfcService';
import { hardwareService } from './HardwareService';
import { SolanaStateService } from './SolanaStateService';
import {
  Transport,
  SchemeId,
  resolveFlex,
  availableTransports,
  ResolvedFlex,
  FlexOptions,
} from '../../../sdk/src/flex';

export class FlexService {
  constructor(private rpcUrl: string = 'https://api.mainnet-beta.solana.com') {}

  async detectTransports(): Promise<Transport[]> {
    const nfc = await nfcService.isSupported().catch(() => false);
    return availableTransports(nfc, false, false);
  }

  async resolve(opts: FlexOptions = {}): Promise<ResolvedFlex> {
    const rules = await new SolanaStateService(this.rpcUrl).detectState();
    const state = opts.state ?? rules.state;
    const hintMap: Record<string, SchemeId> = {
      recovery: SchemeId.QDayRecovery,
      hybrid: SchemeId.Hybrid,
      mldsa44: SchemeId.MlDsa44,
      ed25519: SchemeId.Ed25519,
    };
    const chip = opts.chip ?? hardwareService.currentChip.id;
    const transport = opts.transport ?? (await this.detectTransports())[0] ?? Transport.Qr;
    return resolveFlex({
      transport,
      chip,
      chain: opts.chain ?? 'solana',
      scheme: opts.scheme ?? hintMap[rules.recommendedScheme] ?? 'auto',
      state,
    });
  }
}

export const flexService = new FlexService();
