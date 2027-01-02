import {
  SOLANA_CHAINS,
  WALLET_STANDARD_FEATURES,
  COMPAT_MATRIX,
  walletStandardDescriptor,
  isUniversalProgram,
} from '../src/ecosystem';

describe('Wallet Standard descriptor', () => {
  it('declares solana chains and all signing features', () => {
    const d = walletStandardDescriptor();
    expect(d.wallet).toBe('Horqrux');
    expect(d.chains).toEqual(SOLANA_CHAINS);
    for (const f of ['standard:connect', 'standard:signMessage', 'standard:signTransaction', 'standard:signAndSendTransaction', 'standard:signIn', 'solana:signAllTransactions']) {
      expect(d.features).toContain(f);
    }
  });
});

describe('compat matrix', () => {
  it('covers the major ecosystems incl. Squads, Kamino, Jupiter, wallets', () => {
    const names = COMPAT_MATRIX.map((c) => c.name).join(' ');
    for (const expected of ['Jupiter', 'Kamino', 'Squads', 'Magic Eden', 'Marinade', 'Solana Pay', 'Phantom', 'Solflare', 'Backpack']) {
      expect(names).toContain(expected);
    }
  });

  it('every entry says how it connects', () => {
    for (const c of COMPAT_MATRIX) expect(c.how.length).toBeGreaterThan(0);
  });
});

describe('isUniversalProgram', () => {
  it('accepts any base58-sized program id (universal signing)', () => {
    expect(isUniversalProgram('11111111111111111111111111111111')).toBe(true);
    expect(isUniversalProgram('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')).toBe(true);
    expect(isUniversalProgram('short')).toBe(false);
  });
});
