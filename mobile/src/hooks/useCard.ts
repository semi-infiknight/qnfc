/**
 * useCard hook — React hook wrapping CardService with store sync + error handling.
 */

import { useCallback } from 'react';
import { cardService } from '../services/CardService';
import { useWallet } from '../store/walletStore';
import { SolanaService } from '../services/SolanaService';
import { relayGuardClient } from '../services/RelayGuardClient';

export function useCard() {
  const store = useWallet();

  const connect = useCallback(async () => {
    try {
      relayGuardClient.reset();
      const info = await cardService.connect();
      store.setCardInfo(info);
      return info;
    } catch (e) {
      throw new Error(`Card connection failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, [store]);

  const loadAddress = useCallback(async () => {
    const ed = await cardService.getEd25519Pubkey();
    const ml = await cardService.getMlDsaPubkey();
    const address = SolanaService.pubkeyToBase58(ed);
    store.setAddress(address, Buffer.from(ml.slice(0, 16)).toString('hex'));
    return address;
  }, [store]);

  const verifyPin = useCallback(async (pin: string) => {
    const result = await cardService.verifyPin(pin);
    store.setPinVerified(result.success);
    if (!result.success) {
      throw new Error(`Wrong PIN. ${result.remainingTries} attempts remaining.`);
    }
    return result;
  }, [store]);

  const sign = useCallback(async (messageBytes: Uint8Array) => {
    if (!store.pinVerified) throw new Error('Verify PIN first');
    if (relayGuardClient.anyRelaySuspected()) {
      throw new Error('Relay attack suspected — session aborted');
    }
    return cardService.signTransaction(messageBytes, 0x80);
  }, [store]);

  return { connect, loadAddress, verifyPin, sign, state: store };
}
