package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.RandomData;

/**
 * Distributed Key Generation (DKG) ceremony on card.
 *
 * Research basis: Pedersen DKG (CRYPTO 1991) + Feldman VSS; used by
 * institutional custodians (Fireblocks, Coinbase MPC). Multiple cards
 * jointly generate a key where no single card knows the full secret —
 * each holds a share.
 *
 * Flow (t-of-n cards participating in one ceremony over NFC, phone relays):
 *   1. Each card i picks random polynomial f_i(x) of degree t-1, broadcasts
 *      commitments (Feldman tags) g^{a_ij}.
 *   2. Each card sends share s_ij = f_i(j) to card j (via phone, encrypted).
 *   3. Each card verifies its received shares against commitments (VSS).
 *   4. Final share of card j: s_j = Σ_i s_ij. Group pubkey = Σ_i g^{a_i0}.
 *   No card ever learns the full secret; any t cards can threshold-sign.
 */
public class DkgCeremony {

    private static final short SCALAR_LEN = 32;
    private static final short MAX_PARTIES = 8;

    private byte[][] poly;       // this card's polynomial coefficients (transient)
    private byte[][] commitments; // Feldman tags from all parties
    private byte[] myShare;      // final share after aggregation
    private short partyCount;
    private short threshold;
    private byte state;

    private final RandomData rng;

    public DkgCeremony() {
        rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
        poly = new byte[MAX_PARTIES][SCALAR_LEN];
        commitments = new byte[MAX_PARTIES][SCALAR_LEN];
        myShare = JCSystem.makeTransientByteArray(SCALAR_LEN, JCSystem.CLEAR_ON_DESELECT);
        state = 0;
    }

    /** Round 1: this card generates its polynomial, returns Feldman commitment. */
    public short round1Commit(short t, short myIndex, byte[] commitOut, short off) {
        threshold = t;
        for (short j = 0; j < t; j++) {
            rng.generateData(poly[j], (short) 0, SCALAR_LEN);
        }
        EcP256 ec = new EcP256();
        short w = ec.mulBase(poly[0], (short) 0, SCALAR_LEN, commitOut, off);
        state = 1;
        return w;
    }

    /** Round 2: compute share for party `targetIndex`: f_i(targetIndex). */
    public short round2Share(short targetIndex, byte[] shareOut, short off) {
        byte[] xb = new byte[SCALAR_LEN];
        xb[0] = (byte) targetIndex;
        ScalarField.evalPoly(poly, threshold, xb, ScalarField.ED25519_L, shareOut, off);
        return SCALAR_LEN;
    }

    /** Round 3: aggregate received shares into my final share. */
    public void round3Aggregate(byte[] receivedShares, short off, short count) {
        Util.arrayFillNonAtomic(myShare, (short) 0, SCALAR_LEN, (byte) 0);
        for (short i = 0; i < count; i++) {
            ScalarField.addMod(myShare, (short) 0, receivedShares, (short) (off + i * SCALAR_LEN),
                ScalarField.ED25519_L, myShare, (short) 0);
        }
        state = 3;
    }

    /** VSS verify: check share s_ij against party i's commitment. */
    public boolean verifyShare(byte[] share, short sOff, byte[] commitment, short cOff, short partyIdx) {
        EcP256 ec = new EcP256();
        byte[] lhs = new byte[65];
        short lw = ec.mulBase(share, sOff, SCALAR_LEN, lhs, (short) 0);
        byte[] rhs = new byte[65];
        Util.arrayCopyNonAtomic(commitment, cOff, rhs, (short) 0, (short) 65);
        byte[] xb = new byte[SCALAR_LEN];
        xb[0] = (byte) partyIdx;
        byte[] pow = new byte[SCALAR_LEN];
        pow[0] = 1;
        byte[] term = new byte[65];
        short accLen = 0;
        for (short j = 0; j < threshold; j++) {
            byte[] cj = new byte[65];
            Util.arrayCopyNonAtomic(commitment, (short) (cOff + j * 65), cj, (short) 0, (short) 65);
            byte[] w = new byte[65];
            short wl = ec.mul(pow, (short) 0, SCALAR_LEN, cj, (short) 0, (short) 65, w, (short) 0);
            if (j == 0) {
                Util.arrayCopyNonAtomic(w, (short) 0, rhs, (short) 0, wl);
                accLen = wl;
            } else {
                accLen = ec.add(rhs, (short) 0, accLen, w, (short) 0, wl, term, (short) 0);
                Util.arrayCopyNonAtomic(term, (short) 0, rhs, (short) 0, accLen);
            }
            ScalarField.mulMod(pow, (short) 0, xb, (short) 0, ScalarField.ED25519_L, pow, (short) 0);
        }
        return Util.arrayCompare(lhs, (short) 0, rhs, (short) 0, (short) Math.min(lw, accLen)) == 0;
    }

    public short getGroupPubkey(byte[] out, short off) {
        EcP256 ec = new EcP256();
        byte[] acc = new byte[65];
        short accLen = 0;
        byte[] term = new byte[65];
        for (short i = 0; i < partyCount; i++) {
            if (i == 0) {
                accLen = ec.mulBase(commitments[i], (short) 0, SCALAR_LEN, acc, (short) 0);
            } else {
                accLen = ec.add(acc, (short) 0, accLen, commitments[i], (short) 0, (short) 65, term, (short) 0);
                Util.arrayCopyNonAtomic(term, (short) 0, acc, (short) 0, accLen);
            }
        }
        Util.arrayCopyNonAtomic(acc, (short) 0, out, off, accLen);
        return accLen;
    }
}
