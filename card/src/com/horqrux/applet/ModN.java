package com.horqrux.applet;

import javacard.framework.Util;

/**
 * Big-modulus (up to 2048-bit) modular arithmetic on-card for the VDF:
 * real double-and-add modmul / modpow over arbitrary-length little-endian
 * byte arrays. Slow but sound — VDF verification is a recomputation by design
 * (succinct Wesolowski proofs are future work).
 */
public class ModN {

    /** out = (a + b) mod n, len bytes each. */
    public static short addMod(byte[] a, short aOff, byte[] b, short bOff, byte[] n, short nLen, byte[] out, short outOff) {
        short carry = 0;
        for (short i = 0; i < nLen; i++) {
            short s = (short) ((a[aOff + i] & 0xff) + (b[bOff + i] & 0xff) + carry);
            out[outOff + i] = (byte) s;
            carry = (short) (s >> 8);
        }
        if (carry != 0 || geq(out, outOff, n, (short) 0, nLen)) {
            subInPlace(out, outOff, n, (short) 0, nLen);
        }
        return nLen;
    }

    /** out = (a * b) mod n via double-and-add over a's bits. */
    public static short mulMod(byte[] a, short aOff, byte[] b, short bOff, byte[] n, short nLen, byte[] out, short outOff) {
        byte[] acc = new byte[2048];
        byte[] cur = new byte[2048];
        Util.arrayCopyNonAtomic(a, aOff, cur, (short) 0, nLen);
        for (short i = 0; i < nLen * 8; i++) {
            if (((b[bOff + (i >> 3)] >> (i & 7)) & 1) != 0) {
                addMod(cur, (short) 0, acc, (short) 0, n, nLen, acc, (short) 0);
            }
            addMod(cur, (short) 0, cur, (short) 0, n, nLen, cur, (short) 0);
        }
        Util.arrayCopyNonAtomic(acc, (short) 0, out, outOff, nLen);
        return nLen;
    }

    /** out = a^e mod n, e len bytes LE. */
    public static short powMod(byte[] a, short aOff, byte[] e, short eOff, short eLen, byte[] n, short nLen, byte[] out, short outOff) {
        byte[] result = new byte[2048];
        result[0] = 1;
        byte[] base = new byte[2048];
        Util.arrayCopyNonAtomic(a, aOff, base, (short) 0, nLen);
        for (short i = 0; i < eLen * 8; i++) {
            if (((e[eOff + (i >> 3)] >> (i & 7)) & 1) != 0) {
                mulMod(result, (short) 0, base, (short) 0, n, nLen, result, (short) 0);
            }
            mulMod(base, (short) 0, base, (short) 0, n, nLen, base, (short) 0);
        }
        Util.arrayCopyNonAtomic(result, (short) 0, out, outOff, nLen);
        return nLen;
    }

    /** state = state^2 mod n — one real VDF step (repeated modular squaring). */
    public static short vdfSquare(byte[] state, short off, byte[] n, short nLen, byte[] out, short outOff) {
        return mulMod(state, off, state, off, n, nLen, out, outOff);
    }

    private static boolean geq(byte[] a, short aOff, byte[] b, short bOff, short len) {
        for (short i = (short) (len - 1); i >= 0; i--) {
            short x = (short) (a[aOff + i] & 0xff);
            short y = (short) (b[bOff + i] & 0xff);
            if (x != y) return x > y;
        }
        return true;
    }

    private static void subInPlace(byte[] a, short aOff, byte[] b, short bOff, short len) {
        short borrow = 0;
        for (short i = 0; i < len; i++) {
            short d = (short) ((a[aOff + i] & 0xff) - (b[bOff + i] & 0xff) - borrow);
            a[aOff + i] = (byte) d;
            borrow = (short) ((d >> 8) & 1);
        }
    }
}
