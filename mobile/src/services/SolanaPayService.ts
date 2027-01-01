/**
 * SolanaPayService — Dynamic Solana Pay URL management for the Horqrux card.
 *
 * The card stores a Solana Pay URL in its NDEF record (NFC Type 4 Tag).
 * Any phone tapping the card reads the URL and opens a payment flow —
 * no app install required.
 *
 * URL format (Solana Pay spec):
 *   solana:<recipient>?amount=<SOL>&label=<label>&message=<message>&memo=<memo>
 *
 * The phone app can update the card's NDEF via APDU (INS_SET_NDEF = 0xA0),
 * e.g., to rotate the receiving address or set a payment request amount.
 */

import { nfcService } from './NfcService';
import { ApduClient, CLA, TransceiveFn } from './ApduClient';
import { SolanaService } from './SolanaService';

const INS_SET_NDEF = 0xa0;

export interface SolanaPayParams {
  recipient: string;       // base58 Solana address
  amount?: number;         // SOL amount
  label?: string;
  message?: string;
  memo?: string;
  reference?: string;      // base58 pubkey for payment tracking
}

export class SolanaPayService {
  /** Build a Solana Pay URL from parameters. */
  static buildPayUrl(params: SolanaPayParams): string {
    let url = `solana:${params.recipient}`;
    const query: string[] = [];
    if (params.amount !== undefined) query.push(`amount=${params.amount}`);
    if (params.label) query.push(`label=${encodeURIComponent(params.label)}`);
    if (params.message) query.push(`message=${encodeURIComponent(params.message)}`);
    if (params.memo) query.push(`memo=${encodeURIComponent(params.memo)}`);
    if (params.reference) query.push(`reference=${params.reference}`);
    if (query.length > 0) url += '?' + query.join('&');
    return url;
  }

  /**
   * Write a Solana Pay URL to the card's NDEF record via NFC.
   * After this, tapping the card with any NFC phone opens the payment request.
   */
  async writePayUrlToCard(payUrl: string): Promise<void> {
    const urlBytes = new Uint8Array(Buffer.from(payUrl, 'utf-8'));

    await nfcService.withCard(async (transceive: TransceiveFn) => {
      const client = new ApduClient(transceive);
      await client.selectApplet();

      const apdu = new Uint8Array(5 + urlBytes.length);
      apdu[0] = CLA.PROPRIETARY;
      apdu[1] = INS_SET_NDEF;
      apdu[2] = 0x00;
      apdu[3] = 0x00;
      apdu[4] = urlBytes.length & 0xff;
      apdu.set(urlBytes, 5);

      const raw = await transceive(apdu);
      const sw = (raw[raw.length - 2] << 8) | raw[raw.length - 1];
      if (sw !== 0x9000) throw new Error(`SET_NDEF failed: ${sw.toString(16)}`);
    });
  }

  /**
   * Convenience: build a pay URL for the card's own address and write it to the card.
   * Makes the card a tap-to-receive payment terminal.
   */
  async makeCardReceiveOnly(amount?: number, label?: string): Promise<string> {
    const edPk = await this.getCardAddress();
    const address = SolanaService.pubkeyToBase58(edPk);
    const url = SolanaPayService.buildPayUrl({
      recipient: address,
      amount,
      label: label ?? 'Horqrux Card',
    });
    await this.writePayUrlToCard(url);
    return url;
  }

  private async getCardAddress(): Promise<Uint8Array> {
    const { cardService } = await import('./CardService');
    return cardService.getEd25519Pubkey();
  }
}

export const solanaPayService = new SolanaPayService();
