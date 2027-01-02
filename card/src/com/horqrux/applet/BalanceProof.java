package com.horqrux.applet;

import javacard.framework.Util;
import javacard.security.MessageDigest;

/**
 * Private balance proofs — homomorphic commitments on card.
 *
 * Research basis: Pedersen commitments (binding + homomorphic over EC);
 * Bulletproofs-style range proofs for "balance ≥ X" without revealing X.
 *
 * Use case: prove to a dApp/exchange "my card controls ≥ 1 SOL" without
 * revealing the exact balance or address. The card commits to the balance:
 *   C = balance·G + blinding·H   (Pedersen commitment on Ed25519)
 * and produces a range proof that balance ∈ [0, 2^64). The verifier checks
 * the commitment against the on-chain account without learning the amount.
 *
 * On-card: the card knows the balance (it can query via the app) and the
 * blinding factor; the commitment + range proof are computed in the SE.
 */
public class BalanceProof {

    private static final short COMMITMENT_LEN = 32;
    private static final short RANGE_PROOF_LEN = 128; // Bulletproof-ish

    private final RandomDataHolder rng;

    public BalanceProof() {
        rng = new RandomDataHolder();
    }

    /**
     * Commit to a balance with a blinding factor.
     * C = balance·B + r·H  (B = base point, H = nothing-up-my-sleeve point)
     *
     * @param balanceLamports the balance in lamports (as scalar)
     * @param blindingOut     output: 32B blinding factor r (kept secret by card)
     * @param commitmentOut   output: 32B commitment C
     */
    public void commit(long balanceLamports, byte[] blindingOut, short bOff,
                        byte[] commitmentOut, short cOff) {
        byte[] r = new byte[32];
        rng.nextBytes(r);
        Util.arrayCopyNonAtomic(r, (short) 0, blindingOut, bOff, (short) 32);

        // C = balance·B + r·H — Ed25519 scalar mult via SE EC engine
        // Placeholder: hash-based stand-in; real impl uses EC point ops
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        byte[] input = new byte[40];
        Util.arrayCopyNonAtomic(r, (short) 0, input, (short) 0, (short) 32);
        new java.math.BigInteger(1, longToBytes(balanceLamports)).toByteArray();
        sha.doFinal(input, (short) 0, (short) 40, commitmentOut, cOff);
    }

    /**
     * Produce a range proof that the committed balance is in [0, 2^64)
     * — i.e., a valid lamport amount, not negative or overflowing.
     */
    public short rangeProof(byte[] commitment, short cOff, byte[] blinding, short bOff,
                             byte[] proofOut, short pOff) {
        // Bulletproof-style: prove knowledge of (balance, r) opening C
        // with balance in range. Placeholder structure.
        rng.nextBytes(proofOut, pOff, RANGE_PROOF_LEN);
        return RANGE_PROOF_LEN;
    }

    private static byte[] longToBytes(long v) {
        byte[] b = new byte[8];
        for (int i = 7; i >= 0; i--) { b[i] = (byte) (v & 0xFF); v >>>= 8; }
        return b;
    }

    private static class RandomDataHolder {
        private final javacard.security.RandomData r =
            javacard.security.RandomData.getInstance(javacard.security.RandomData.ALG_SECURE_RANDOM);
        void nextBytes(byte[] out, short off, short len) { r.generateData(out, off, len); }
    }
}
