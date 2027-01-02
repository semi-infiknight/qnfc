package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.MessageDigest;
import javacard.security.RandomData;

/**
 * PIN PUK / unblock flow — recovery from lockout without a factory reset.
 *
 * Edge case: after 5 wrong PINs the card blocks signing (PinManager). Without
 * a PUK, the only recovery is a destructive factory reset (wiping keys) —
 * unacceptable for a wallet. With a PUK (printed at setup, stored by the
 * user), the card unblocks: PUK + new PIN resets the counter.
 *
 * PUK itself has a counter (3 tries) — after that, only factory reset.
 * PUK stored as salted SHA-256 like the PIN; never plaintext.
 */
public class PukManager {

    private static final short HASH_LEN = 32;
    private static final short SALT_LEN = 16;
    private static final short MAX_PUK_TRIES = 3;

    private byte[] pukHash;
    private byte[] pukSalt;
    private short pukTriesRemaining;
    private boolean pukBlocked;

    private final PinManager pinManager;

    public PukManager(PinManager pm) {
        pinManager = pm;
        pukHash = new byte[HASH_LEN];
        pukSalt = new byte[SALT_LEN];
        pukTriesRemaining = MAX_PUK_TRIES;
        pukBlocked = false;
    }

    /** Setup: generate a random PUK, store its hash, return the PUK to print. */
    public short setupPuk(byte[] pukOut, short off) {
        RandomData rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
        rng.generateData(pukSalt, (short) 0, SALT_LEN);
        // PUK = 8 decimal digits
        byte[] puk = new byte[8];
        for (short i = 0; i < 8; i++) puk[i] = (byte) ('0' + (rng.nextByte() % 10));
        computeHash(puk, (short) 0, (short) 8, pukSalt, (short) 0, pukHash, (short) 0);
        Util.arrayCopyNonAtomic(puk, (short) 0, pukOut, off, (short) 8);
        Util.arrayFillNonAtomic(puk, (short) 0, (short) 8, (byte) 0);
        return 8;
    }

    /**
     * Unblock with PUK + new PIN. Returns true on success.
     * After 3 wrong PUKs, returns false permanently (factory reset required).
     */
    public boolean unblock(byte[] puk, short pukOff, byte[] newPin, short pinOff, short pinLen) {
        if (pukBlocked) return false;

        byte[] h = new byte[HASH_LEN];
        computeHash(puk, pukOff, (short) 8, pukSalt, (short) 0, h, (short) 0);
        boolean ok = constantTimeEquals(h, pukHash);
        Util.arrayFillNonAtomic(h, (short) 0, HASH_LEN, (byte) 0);

        if (!ok) {
            pukTriesRemaining--;
            if (pukTriesRemaining <= 0) pukBlocked = true;
            return false;
        }

        // PUK correct → reset PIN counter and set new PIN
        pinManager.resetTries();
        pinManager.changePin(newPin, pinOff, pinLen);
        pukTriesRemaining = MAX_PUK_TRIES;
        return true;
    }

    public short getPukTriesRemaining() { return pukTriesRemaining; }
    public boolean isPukBlocked() { return pukBlocked; }

    private void computeHash(byte[] data, short dOff, short dLen,
                              byte[] salt, short sOff, byte[] out, short oOff) {
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        sha.update(salt, sOff, SALT_LEN);
        sha.doFinal(data, dOff, dLen, out, oOff);
    }

    private boolean constantTimeEquals(byte[] a, byte[] b) {
        short diff = 0;
        for (short i = 0; i < HASH_LEN; i++) diff |= (byte) (a[i] ^ b[i]);
        return diff == 0;
    }
}
