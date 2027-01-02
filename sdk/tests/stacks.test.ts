import {
  EXPLORERS,
  explorerTxUrl,
  explorerAddressUrl,
  isX402Response,
  parseX402Challenge,
  encodeX402Payment,
  lookupProgram,
  KNOWN_PROGRAMS,
  SUPPORTED_STACKS,
} from '../src/stacks';

describe('explorers', () => {
  it('builds cluster-aware urls', () => {
    expect(explorerTxUrl('sig123')).toBe('https://solscan.io/tx/sig123');
    expect(explorerTxUrl('sig123', 'devnet')).toContain('cluster=devnet');
    expect(explorerAddressUrl('addr')).toBe('https://solscan.io/account/addr');
    expect(EXPLORERS.mainnet.length).toBeGreaterThanOrEqual(3);
  });
});

describe('x402', () => {
  it('detects 402', () => {
    expect(isX402Response(402)).toBe(true);
    expect(isX402Response(200)).toBe(false);
  });

  it('parses a base64 X-PAYMENT-REQUIRED header', () => {
    const challenge = {
      scheme: 'exact',
      network: 'solana-mainnet',
      maxAmountRequired: '10000',
      payTo: 'PayToAddress',
      asset: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      resource: 'https://api.example.com/data',
    };
    const header = Buffer.from(JSON.stringify({ accepts: [challenge] })).toString('base64');
    const parsed = parseX402Challenge({ 'x-payment-required': header }, null);
    expect(parsed?.payTo).toBe('PayToAddress');
    expect(parsed?.maxAmountRequired).toBe('10000');
  });

  it('parses an accepts[] body', () => {
    const parsed = parseX402Challenge({}, { accepts: [{ scheme: 'exact', network: 'solana-devnet', maxAmountRequired: '5', payTo: 'X', asset: 'A', resource: 'r' }] });
    expect(parsed?.network).toBe('solana-devnet');
  });

  it('returns null when nothing parseable', () => {
    expect(parseX402Challenge({}, null)).toBeNull();
    expect(parseX402Challenge({ 'x-payment-required': '!!!notbase64json' }, null)).toBeNull();
  });

  it('round-trips the X-PAYMENT header', () => {
    const encoded = encodeX402Payment({ scheme: 'exact', network: 'solana-mainnet', txSignature: 'sig', payer: 'payer' });
    const decoded = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
    expect(decoded.txSignature).toBe('sig');
  });
});

describe('program registry', () => {
  it('knows the core programs', () => {
    expect(lookupProgram('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA').name).toBe('SPL Token');
    expect(lookupProgram('JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4').category).toBe('dex');
    expect(lookupProgram('SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf').name).toContain('Squads');
  });

  it('flags unknown programs but never blocks them', () => {
    const p = lookupProgram('SomeUnknownProgramId1111111111111111111111111');
    expect(p.verified).toBe(false);
    expect(p.category).toBe('unknown');
  });

  it('every known program has metadata', () => {
    for (const p of KNOWN_PROGRAMS) {
      expect(p.name.length).toBeGreaterThan(0);
      expect(p.programId.length).toBeGreaterThanOrEqual(32);
    }
  });
});

describe('SUPPORTED_STACKS', () => {
  it('lists x402 and the emerging stacks', () => {
    const joined = SUPPORTED_STACKS.join(' ');
    expect(joined).toContain('x402');
    expect(joined).toContain('ZK compression');
    expect(joined).toContain('Token-2022');
    expect(joined).toContain('arbitrary smart contracts');
  });
});
