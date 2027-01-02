package com.horqrux.applet;

import javacard.framework.Util;

/**
 * Scalar-field arithmetic on-card — real mod-m operations for 32-byte
 * little-endian scalars, used by VSS, DKG and threshold signing.
 *
 *   ED25519_L = 2^252 + 27742317777372353535851937790883648493
 *   MLDSA_Q   = 8380417
 *
 * Implementation: double-and-add modular multiplication (256 iterations of
 * add/reduce per multiply) — sound and constant-structure; throughput is
 * bounded but correct, which matters more on a secure element than speed.
 * Mirrored and unit-tested (with known-answer vectors) in sdk/src/scalar.ts.
 */
public class ScalarField {

    public static final byte[] ED25519_L = new byte[] {
        (byte) 0xed, (byte) 0xd3, (byte) 0xf5, (byte) 0x5c, (byte) 0x1a, (byte) 0x63, (byte) 0x12, (byte) 0x58,
        (byte) 0xd6, (byte) 0x9c, (byte) 0xf7, (byte) 0xa2, (byte) 0xde, (byte) 0xf9, (byte) 0xde, (byte) 0x14,
        (byte) 0x00, (byte) 0x00, (byte) 0x00, (byte) 0x00, (byte) 0x00, (byte) 0x00, (byte) 0x00, (byte) 0x00,
        (byte) 0x00, (byte) 0x00, (byte) 0x00, (byte) 0x00, (byte) 0x00, (byte) 0x00, (byte) 0x00, (byte) 0x10
    };

    public static final short MLDSA_Q = 8380417;

    /** out = (a + b) mod m, all 32-byte LE. */
    public static short addMod(byte[] a, short aOff, byte[] b, short bOff, byte[] m, byte[] out, short outOff) {
        short carry = 0;
        for (short i = 0; i < 32; i++) {
            short s = (short) ((a[aOff + i] & 0xff) + (b[bOff + i] & 0xff) + carry);
            out[outOff + i] = (byte) s;
            carry = (short) (s >> 8);
        }
        if (carry != 0 || geq(out, outOff, m, (short) 0)) {
            subModInPlace(out, outOff, m, (short) 0);
        }
        return 32;
    }

    /** out = (a - b) mod m. */
    public static short subMod(byte[] a, short aOff, byte[] b, short bOff, byte[] m, byte[] out, short outOff) {
        short borrow = 0;
        for (short i = 0; i < 32; i++) {
            short d = (short) ((a[aOff + i] & 0xff) - (b[bOff + i] & 0xff) - borrow);
            out[outOff + i] = (byte) d;
            borrow = (short) ((d >> 8) & 1);
        }
        if (borrow != 0) {
            addInPlaceRaw(out, outOff, m, (short) 0);
        }
        return 32;
    }

    /** out = (a * b) mod m via double-and-add. */
    public static short mulMod(byte[] a, short aOff, byte[] b, short bOff, byte[] m, byte[] out, short outOff) {
        byte[] acc = new byte[32];
        byte[] cur = new byte[32];
        Util.arrayCopyNonAtomic(a, aOff, cur, (short) 0, (short) 32);
        for (short i = 0; i < 256; i++) {
            if (((b[bOff + (i >> 3)] >> (i & 7)) & 1) != 0) {
                addMod(cur, (short) 0, acc, (short) 0, m, acc, (short) 0);
            }
            addMod(cur, (short) 0, cur, (short) 0, m, cur, (short) 0);
        }
        Util.arrayCopyNonAtomic(acc, (short) 0, out, outOff, (short) 32);
        return 32;
    }

    /** out = a^e mod m (square-and-multiply), e as 32-byte LE. */
    public static short powMod(byte[] a, short aOff, byte[] e, short eOff, byte[] m, byte[] out, short outOff) {
        byte[] result = new byte[32];
        result[0] = 1;
        byte[] base = new byte[32];
        Util.arrayCopyNonAtomic(a, aOff, base, (short) 0, (short) 32);
        for (short i = 0; i < 256; i++) {
            if (((e[eOff + (i >> 3)] >> (i & 7)) & 1) != 0) {
                mulMod(result, (short) 0, base, (short) 0, m, result, (short) 0);
            }
            mulMod(base, (short) 0, base, (short) 0, m, base, (short) 0);
        }
        Util.arrayCopyNonAtomic(result, (short) 0, out, outOff, (short) 32);
        return 32;
    }

    /** out = a^(m-2) mod m — modular inverse for prime m (Fermat). */
    public static short invMod(byte[] a, short aOff, byte[] m, byte[] out, short outOff) {
        byte[] e = new byte[32];
        Util.arrayCopyNonAtomic(m, (short) 0, e, (short) 0, (short) 32);
        e[0] = (byte) (e[0] - 2);
        return powMod(a, aOff, e, (short) 0, m, out, outOff);
    }

    /** Horner: out = f(x) = Σ coeffs[j]·x^j mod m. coeffs is t arrays of 32B. */
    public static short evalPoly(byte[][] coeffs, short t, byte[] x, byte[] m, byte[] out, short outOff) {
        byte[] acc = new byte[32];
        byte[] tmp = new byte[32];
        for (short j = (short) (t - 1); j >= 0; j--) {
            mulMod(acc, (short) 0, x, (short) 0, m, tmp, (short) 0);
            addMod(tmp, (short) 0, coeffs[j], (short) 0, m, acc, (short) 0);
        }
        Util.arrayCopyNonAtomic(acc, (short) 0, out, outOff, (short) 32);
        return 32;
    }

    private static boolean geq(byte[] a, short aOff, byte[] b, short bOff) {
        for (short i = 31; i >= 0; i--) {
            short x = (short) (a[aOff + i] & 0xff);
            short y = (short) (b[bOff + i] & 0xff);
            if (x != y) return x > y;
        }
        return true;
    }

    private static void subModInPlace(byte[] a, short aOff, byte[] b, short bOff) {
        short borrow = 0;
        for (short i = 0; i < 32; i++) {
            short d = (short) ((a[aOff + i] & 0xff) - (b[bOff + i] & 0xff) - borrow);
            a[aOff + i] = (byte) d;
            borrow = (short) ((d >> 8) & 1);
        }
    }

    private static void addInPlaceRaw(byte[] a, short aOff, byte[] b, short bOff) {
        short carry = 0;
        for (short i = 0; i < 32; i++) {
            short s = (short) ((a[aOff + i] & 0xff) + (b[bOff + i] & 0xff) + carry);
            a[aOff + i] = (byte) s;
            carry = (short) (s >> 8);
        }
    }
}
