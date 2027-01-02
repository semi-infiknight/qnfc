package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.MessageDigest;
import javacard.security.RandomData;

/**
 * Verifiable Secret Sharing (VSS) backup — upgrade from the blob-clone model.
 *
 * Research basis: Shamir secret sharing + Feldman/Pedersen VSS (CRYPTO 1987/1991);
 * used in production wallets (e.g., Casa, Unchained) for inheritance.
 *
 * Instead of cloning the full key to backup cards (BackupManager), the card
 * splits its key into n shares with threshold t (e.g., 2-of-3). Any t shares
 * reconstruct the key; fewer than t reveal nothing. Each backup card holds
 * ONE share + a VSS verification tag, so a stolen single backup card is
 * useless.
 *
 * Share i = f(i) where f(x) = s + a1·x + ... + a_{t-1}·x^{t-1} mod l
 * (Ed25519) — polynomial over the scalar field. VSS tag: g^{a_j} lets each
 * shareholder verify its share is consistent without revealing s.
 */
public class VssBackup {

    private static final short SCALAR_LEN = 32;
    private static final short SHARE_LEN = 34; // 2B index + 32B value

    private final RandomData rng;

    public VssBackup() {
        rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
    }

    /**
     * Split the Ed25519 scalar s into n shares, threshold t.
     * Returns shares as (index || value) pairs.
     *
     * @param s        the secret scalar (32B) — from KeyManager, never leaves SE
     * @param n        total shares
     * @param t        threshold
     * @param sharesOut output: n × 34B
     * @return number of bytes written
     */
    public short split(byte[] s, short sOff, short n, short t,
                        byte[] sharesOut, short outOff) {
        if (t > n || n > 255) return 0;

        // Random polynomial coefficients a_1..a_{t-1} (s is a_0)
        byte[][] coeffs = new byte[t][SCALAR_LEN];
        Util.arrayCopyNonAtomic(s, sOff, coeffs[0], (short) 0, SCALAR_LEN);
        for (short j = 1; j < t; j++) {
            rng.generateData(coeffs[j], (short) 0, SCALAR_LEN);
        }

        // Share for x=i: f(i) = Σ a_j · i^j mod l
        short o = outOff;
        for (short i = 1; i <= n; i++) {
            byte[] share = evalPoly(coeffs, t, i);
            Util.setShort(sharesOut, o, i);
            Util.arrayCopyNonAtomic(share, (short) 0, sharesOut, (short) (o + 2), SCALAR_LEN);
            o += SHARE_LEN;
        }
        return (short) (o - outOff);
    }

    /**
     * Reconstruct the secret from t shares via Lagrange interpolation at x=0.
     */
    public short reconstruct(byte[] shares, short sharesOff, short t,
                              byte[] secretOut, short outOff) {
        byte[] m = ScalarField.ED25519_L;
        byte[] secret = new byte[SCALAR_LEN];
        byte[] num = new byte[SCALAR_LEN];
        byte[] den = new byte[SCALAR_LEN];
        byte[] lambda = new byte[SCALAR_LEN];
        byte[] term = new byte[SCALAR_LEN];
        num[0] = 1;
        for (short j = 0; j < t; j++) {
            short xj = Util.getShort(shares, (short) (sharesOff + j * SHARE_LEN));
            Util.arrayFillNonAtomic(num, (short) 0, SCALAR_LEN, (byte) 0);
            Util.arrayFillNonAtomic(den, (short) 0, SCALAR_LEN, (byte) 0);
            num[0] = 1;
            den[0] = 1;
            for (short k = 0; k < t; k++) {
                if (k == j) continue;
                short xk = Util.getShort(shares, (short) (sharesOff + k * SHARE_LEN));
                byte[] xkB = new byte[SCALAR_LEN];
                xkB[0] = (byte) xk;
                byte[] negXk = new byte[SCALAR_LEN];
                ScalarField.subMod(new byte[SCALAR_LEN], (short) 0, xkB, (short) 0, m, negXk, (short) 0);
                ScalarField.mulMod(num, (short) 0, negXk, (short) 0, m, num, (short) 0);
                byte[] xjB = new byte[SCALAR_LEN];
                xjB[0] = (byte) xj;
                byte[] diff = new byte[SCALAR_LEN];
                ScalarField.subMod(xjB, (short) 0, xkB, (short) 0, m, diff, (short) 0);
                ScalarField.mulMod(den, (short) 0, diff, (short) 0, m, den, (short) 0);
            }
            ScalarField.invMod(den, (short) 0, m, lambda, (short) 0);
            ScalarField.mulMod(num, (short) 0, lambda, (short) 0, m, lambda, (short) 0);
            byte[] yj = new byte[SCALAR_LEN];
            Util.arrayCopyNonAtomic(shares, (short) (sharesOff + j * SHARE_LEN + 2), yj, (short) 0, SCALAR_LEN);
            ScalarField.mulMod(yj, (short) 0, lambda, (short) 0, m, term, (short) 0);
            ScalarField.addMod(secret, (short) 0, term, (short) 0, m, secret, (short) 0);
        }
        Util.arrayCopyNonAtomic(secret, (short) 0, secretOut, outOff, SCALAR_LEN);
        return SCALAR_LEN;
    }

    /** Feldman VSS verification tag: g^{a_j} for each coefficient. */
    public short vssTags(byte[][] coeffs, short t, byte[] tagsOut, short outOff) {
        EcP256 ec = new EcP256();
        short o = outOff;
        for (short j = 0; j < t; j++) {
            short w = ec.mulBase(coeffs[j], (short) 0, SCALAR_LEN, tagsOut, o);
            o += w;
        }
        return (short) (o - outOff);
    }

    private byte[] evalPoly(byte[][] coeffs, short t, short x) {
        byte[] m = ScalarField.ED25519_L;
        byte[] xb = new byte[SCALAR_LEN];
        xb[0] = (byte) x;
        byte[] result = new byte[SCALAR_LEN];
        ScalarField.evalPoly(coeffs, t, xb, m, result, (short) 0);
        return result;
    }
}
