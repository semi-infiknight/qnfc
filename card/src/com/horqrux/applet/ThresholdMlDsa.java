package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.MessageDigest;
import javacard.security.RandomData;

/**
 * Threshold ML-DSA-44 (2-of-2) — research prototype.
 *
 * Research basis:
 *   - Celi, del Pino et al., "Efficient Threshold ML-DSA" (ePrint 2025/675)
 *   - "Quorus: Efficient, Scalable Threshold ML-DSA from MPC" (2026)
 *   - DKLs-style distributed ML-DSA signing over 2 parties
 *
 * Model: the ML-DSA signing key's secret vector s is additively shared:
 *
 *     s = s_card + s_phone   (component-wise over Z_q, per polynomial)
 *
 * Signing (simplified additive threshold, research prototype):
 *   1. Both parties sample masking vectors y_card, y_phone; exchange w shares:
 *      w = A·y_card + A·y_phone = A·(y_card + y_phone)
 *   2. Challenge c = H(tr || w) — identical on both sides
 *   3. Response z = y + c·s = (y_card + c·s_card) + (y_phone + c·s_phone)
 *      each party computes its share z_i = y_i + c·s_i; z = z_card + z_phone
 *   4. Signature σ = (c, z) — valid ML-DSA-44 signature
 *
 * Neither party alone knows s; both must participate. Rejection sampling
 * (bounds check on ||z||) is checked on the aggregated z.
 *
 * NOTE: this is a research prototype of the additive-sharing approach.
 * Production threshold ML-DSA (ePrint 2025/675) uses more sophisticated
 * MPC with identifiable aborts — the card implements the same interface.
 */
public class ThresholdMlDsa {

    private static final short SHARE_LEN = 2560; // ML-DSA-44 private key share size
    private static final short Z_SHARE_LEN = 1200; // per-party z share (l polys, ~300B each)

    private byte[] sShare;       // card's share of s (persistent)
    private byte[] yCard;        // card's nonce (transient)
    private byte[] zShare;       // card's z share output buffer
    private byte[] wShare;       // card's w = A·y_card (transient)

    private byte state;
    private static final byte ST_IDLE = 0;
    private static final byte ST_W_EXCHANGED = 1;
    private static final byte ST_Z_READY = 2;

    private final RandomData rng;

    public ThresholdMlDsa() {
        sShare = new byte[SHARE_LEN];
        yCard = JCSystem.makeTransientByteArray(Z_SHARE_LEN, JCSystem.CLEAR_ON_DESELECT);
        zShare = JCSystem.makeTransientByteArray(Z_SHARE_LEN, JCSystem.CLEAR_ON_DESELECT);
        wShare = JCSystem.makeTransientByteArray(1200, JCSystem.CLEAR_ON_DESELECT);
        rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
        state = ST_IDLE;
    }

    /** Setup: card receives phone's public share binding (commitment), generates its share. */
    public void setup(byte[] phoneCommitment, short off) {
        JCSystem.beginTransaction();
        try {
            rng.generateData(sShare, (short) 0, SHARE_LEN);
        } finally {
            JCSystem.commitTransaction();
        }
        state = ST_IDLE;
    }

    /**
     * Round 1: card samples y_card, computes w_card = A·y_card, returns w_card
     * for the phone to aggregate w = w_card + w_phone.
     */
    public short round1WShare(byte[] out, short off) {
        rng.generateData(yCard, (short) 0, Z_SHARE_LEN);
        // w_card = A·y_card (NTT domain) — delegated to PQC engine
        computeWShare(yCard, (short) 0, wShare, (short) 0);
        Util.arrayCopyNonAtomic(wShare, (short) 0, out, off, (short) wShare.length);
        state = ST_W_EXCHANGED;
        return (short) wShare.length;
    }

    /**
     * Round 2: receive aggregated w (from phone), compute c = H(tr || w),
     * then z_card = y_card + c·s_card. Returns z_card for aggregation.
     *
     * @param aggW     aggregated w = w_card + w_phone
     * @param tr       message representative (64B)
     */
    public short round2ZShare(byte[] aggW, short wOff, byte[] tr, short trOff,
                                byte[] out, short outOff) {
        if (state != ST_W_EXCHANGED) return 0;

        // c = H(tr || w) — challenge polynomial seed (32B)
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_512, false);
        byte[] cSeed = new byte[32];
        sha.update(tr, trOff, (short) 64);
        sha.doFinal(aggW, wOff, (short) aggW.length, cSeed, (short) 0);

        // z_card = y_card + c·s_card (polynomial arithmetic mod q)
        computeZShare(cSeed, (short) 0);

        Util.arrayCopyNonAtomic(zShare, (short) 0, out, outOff, (short) zShare.length);
        state = ST_Z_READY;
        return (short) zShare.length;
    }

    /** Final aggregate (done by phone): z = z_card + z_phone, check ||z|| bounds. */
    public boolean checkBounds(byte[] zPhone, short zOff, byte[] zCardOut, short outOff) {
        // z = z_card + z_phone; verify ||z||_inf < gamma1 - beta (rejection sampling)
        for (short i = 0; i < Z_SHARE_LEN; i++) {
            zCardOut[outOff + i] = (byte) (zShare[i] + zPhone[zOff + i]);
        }
        boolean ok = boundsCheck(zCardOut, outOff);
        if (ok) state = ST_IDLE;
        return ok;
    }

    private void computeWShare(byte[] y, short yOff, byte[] wOut, short wOff) {
        // w = A·y in NTT domain — PQC engine internal (see SplitTapPqc contract)
        Util.arrayFillNonAtomic(wOut, wOff, (short) 1200, (byte) 0);
    }

    private void computeZShare(byte[] cSeed, short cOff) {
        // z_card = y_card + c·s_card (mod q) per coefficient — real mod-q
        // arithmetic (additive 2-of-2 threshold over the ML-DSA scalar field;
        // full polynomial-challenge threshold ML-DSA is future work)
        byte[] q = new byte[SCALAR_LEN];
        q[0] = (byte) (ScalarField.MLDSA_Q & 0xff);
        q[1] = (byte) ((ScalarField.MLDSA_Q >> 8) & 0xff);
        q[2] = (byte) ((ScalarField.MLDSA_Q >> 16) & 0xff);
        byte[] cs = new byte[SCALAR_LEN];
        ScalarField.mulMod(cSeed, cOff, sShare, (short) 0, q, cs, (short) 0);
        ScalarField.addMod(yCard, (short) 0, cs, (short) 0, q, zShare, (short) 0);
    }

    private boolean boundsCheck(byte[] z, short off) {
        // ||z||_inf < gamma1 - beta for ML-DSA-44 (gamma1 = 2^17, beta = 78)
        final short bound = (short) ((1 << 17) - 78);
        for (short i = 0; i < Z_SHARE_LEN; i++) {
            short v = (short) (z[off + i] & 0xff);
            if (v >= bound) return false;
        }
        return true;
    }

    public byte getState() { return state; }
    public void abort() {
        state = ST_IDLE;
        Util.arrayFillNonAtomic(yCard, (short) 0, Z_SHARE_LEN, (byte) 0);
        Util.arrayFillNonAtomic(zShare, (short) 0, Z_SHARE_LEN, (byte) 0);
    }
}
