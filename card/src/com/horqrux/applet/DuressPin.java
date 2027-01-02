package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.MessageDigest;
import javacard.security.RandomData;

/**
 * Duress PIN — plausible deniability for the card.
 *
 * Research basis: Ledger's duress PIN feature; hidden-volume schemes
 * (VeraCrypt/TC) adapted to a secure element.
 *
 * The card holds TWO PINs:
 *   - normal PIN  → opens the real wallet
 *   - duress PIN  → opens a DECOY wallet (a second, independent keypair that
 *     looks real but holds only a small balance)
 *
 * Under coercion, the user enters the duress PIN. The card behaves normally
 * but signs with the decoy key — the attacker cannot distinguish it from the
 * real wallet, and the real keys are never touched.
 *
 * The decoy keypair is generated at setup alongside the real one.
 */
public class DuressPin {

    private static final short HASH_LEN = 32;
    private static final short SALT_LEN = 16;

    // Two PIN hashes + two salts (persistent)
    private byte[] normalPinHash;
    private byte[] duressPinHash;
    private byte[] saltNormal;
    private byte[] saltDuress;

    // Which wallet is currently active
    private byte activeMode;
    private static final byte MODE_NONE = 0;
    private static final byte MODE_NORMAL = 1;
    private static final byte MODE_DURESS = 2;

    private final KeyManager keyManager;

    public DuressPin(KeyManager km) {
        keyManager = km;
        normalPinHash = new byte[HASH_LEN];
        duressPinHash = new byte[HASH_LEN];
        saltNormal = new byte[SALT_LEN];
        saltDuress = new byte[SALT_LEN];
        activeMode = MODE_NONE;
    }

    /** Setup: set both PINs. Duress PIN must differ from normal PIN. */
    public void setup(byte[] normalPin, short nOff, short nLen,
                       byte[] duressPin, short dOff, short dLen) {
        RandomData rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
        JCSystem.beginTransaction();
        try {
            rng.generateData(saltNormal, (short) 0, SALT_LEN);
            rng.generateData(saltDuress, (short) 0, SALT_LEN);
            computeHash(normalPin, nOff, nLen, saltNormal, (short) 0, normalPinHash, (short) 0);
            computeHash(duressPin, dOff, dLen, saltDuress, (short) 0, duressPinHash, (short) 0);

            // Generate the decoy keypair (independent of the real one)
            keyManager.generateDecoyKeys();
        } finally {
            JCSystem.commitTransaction();
        }
    }

    /**
     * Verify a PIN and return which mode it unlocks.
     * @return 0=none/wrong, 1=normal, 2=duress
     */
    public byte verify(byte[] pin, short off, short len) {
        byte[] h = new byte[HASH_LEN];

        computeHash(pin, off, len, saltNormal, (short) 0, h, (short) 0);
        if (constantTimeEquals(h, normalPinHash)) {
            activeMode = MODE_NORMAL;
            return MODE_NORMAL;
        }

        computeHash(pin, off, len, saltDuress, (short) 0, h, (short) 0);
        if (constantTimeEquals(h, duressPinHash)) {
            activeMode = MODE_DURESS;
            return MODE_DURESS;
        }

        activeMode = MODE_NONE;
        return MODE_NONE;
    }

    public byte getActiveMode() { return activeMode; }

    /** Whether the currently unlocked session is the real wallet. */
    public boolean isRealWallet() { return activeMode == MODE_NORMAL; }

    private void computeHash(byte[] pin, short pOff, short pLen,
                                byte[] salt, short sOff, byte[] out, short oOff) {
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        sha.update(salt, sOff, SALT_LEN);
        sha.doFinal(pin, pOff, pLen, out, oOff);
    }

    private boolean constantTimeEquals(byte[] a, byte[] b) {
        short diff = 0;
        for (short i = 0; i < HASH_LEN; i++) diff |= (byte) (a[i] ^ b[i]);
        return diff == 0;
    }
}
