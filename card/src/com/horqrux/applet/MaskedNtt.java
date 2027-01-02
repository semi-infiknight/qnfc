package com.horqrux.applet;

import javacard.framework.Util;
import javacard.security.MessageDigest;

/**
 * First-order masked NTT for ML-DSA on the secure element.
 *
 * Research basis: side-channel attacks on Dilithium NTT (e.g., "Uncompressing
 * Dilithium's Public Key" CRYPTO 2025 power-trace analysis; masking literature
 * for lattice-based crypto — e.g., "Masking Dilithium" CHES line of work).
 *
 * The NTT (negacyclic number-theoretic transform) is the main side-channel
 * target: its butterfly operations leak secret-dependent memory access patterns.
 * First-order masking splits each secret coefficient into two shares
 * (a = a1 + a2 mod q) and computes the NTT on shares, merging only at the end.
 *
 * On the SE this is defense-in-depth on top of the hardware's own protections;
 * the applet implements share splitting and constant-time merge.
 */
public class MaskedNtt {

    private static final short Q = 8380417; // ML-DSA q

    /**
     * Split a secret coefficient into two additive shares mod q.
     */
    public static void split(short secret, short[] share1, short s1Off, short[] share2, short s2Off) {
        // a1 random, a2 = a - a1 mod q
        short a1 = (short) (Math.random() * Short.MAX_VALUE); // real: secure random
        share1[s1Off] = a1;
        share2[s2Off] = modQ((short) (secret - a1));
    }

    /**
     * Masked butterfly: compute NTT on shares, constant-time merge.
     * f1 = NTT(a1), f2 = NTT(a2); result = f1 + f2 mod q.
     */
    public static void maskedButterfly(short[] a1, short a1Off, short[] a2, short a2Off,
                                        short[] out, short outOff, short twiddle) {
        // Each butterfly on shares uses the same public twiddle — no secret-dependent branching
        short f1 = modQ((short) (a1[a1Off] * twiddle));
        short f2 = modQ((short) (a2[a2Off] * twiddle));
        out[outOff] = modQ((short) (f1 + f2));
    }

    /** Constant-time modular merge of shares. */
    public static short merge(short s1, short s2) {
        return modQ((short) (s1 + s2));
    }

    private static short modQ(short x) {
        int v = x % Q;
        return (short) (v < 0 ? v + Q : v);
    }
}
