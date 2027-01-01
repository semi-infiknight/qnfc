/**
 * App store + zustand store for Horqrux wallet state.
 */

import { create } from 'zustand';
import { CardInfo, HybridSignature } from '../services/ApduClient';

interface WalletState {
  cardInfo: CardInfo | null;
  ed25519Address: string | null;
  mlDsaPubkey: string | null;
  pinVerified: boolean;
  thresholdEnabled: boolean;
  biometricEnabled: boolean;
  onboardingComplete: boolean;
  setCardInfo: (i: CardInfo) => void;
  setAddress: (ed: string, ml: string) => void;
  setPinVerified: (v: boolean) => void;
  setThreshold: (v: boolean) => void;
  setBiometric: (v: boolean) => void;
  setOnboarding: (v: boolean) => void;
  reset: () => void;
}

export const useWallet = create<WalletState>((set) => ({
  cardInfo: null,
  ed25519Address: null,
  mlDsaPubkey: null,
  pinVerified: false,
  thresholdEnabled: false,
  biometricEnabled: false,
  onboardingComplete: false,
  setCardInfo: (cardInfo) => set({ cardInfo }),
  setAddress: (ed25519Address, mlDsaPubkey) => set({ ed25519Address, mlDsaPubkey }),
  setPinVerified: (pinVerified) => set({ pinVerified }),
  setThreshold: (thresholdEnabled) => set({ thresholdEnabled }),
  setBiometric: (biometricEnabled) => set({ biometricEnabled }),
  setOnboarding: (onboardingComplete) => set({ onboardingComplete }),
  reset: () => set({
    cardInfo: null, ed25519Address: null, mlDsaPubkey: null,
    pinVerified: false, thresholdEnabled: false,
    biometricEnabled: false, onboardingComplete: false,
  }),
}));
