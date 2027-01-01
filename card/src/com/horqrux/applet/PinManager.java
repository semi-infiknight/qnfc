package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.MessageDigest;
import javacard.security.RandomData;

/**
 * PIN management with anti-hammering protection.
 *
 * Default PIN is provisioned at factory. After N failed attempts the card
 * blocks signing until a successful PIN entry or factory reset.
 * PIN is stored as a salted SHA-256 hash — never in plaintext.
 */
public class PinManager {

    private static final short PIN_MIN_LEN = 4;
    private static final short PIN_MAX_LEN = 8;
    private static final short HASH_LEN = 32;
    private static final short SALT_LEN = 16;

    private final short maxTries;
    private short remainingTries;

    // Persistent storage
    private byte[] pinHash;
    private byte[] salt;
    private boolean pinSet;
    private boolean blocked;

    public PinManager(short maxAttempts) {
        maxTries = maxAttempts;
        remainingTries = maxAttempts;
        pinHash = new byte[HASH_LEN];
        salt = new byte[SALT_LEN];
        pinSet = false;
        blocked = false;

        // Generate random salt
        RandomData rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
        rng.generateData(salt, (short) 0, SALT_LEN);

        // Set default PIN "0000" hashed
        setDefaultPin();
    }

    private void setDefaultPin() {
        byte[] defaultPin = { 0x30, 0x30, 0x30, 0x30 }; // "0000"
        computeHash(defaultPin, (short) 0, (short) defaultPin.length, pinHash, (short) 0);
        pinSet = true;
    }

    public boolean verifyPin(byte[] pinData, short offset, short length) {
        if (blocked) {
            return false;
        }
        if (length < PIN_MIN_LEN || length > PIN_MAX_LEN) {
            decrementTries();
            return false;
        }

        byte[] computed = new byte[HASH_LEN];
        computeHash(pinData, offset, length, computed, (short) 0);

        boolean match = true;
        for (short i = 0; i < HASH_LEN; i++) {
            if (computed[i] != pinHash[i]) {
                match = false;
                break;
            }
        }

        Util.arrayFillNonAtomic(computed, (short) 0, HASH_LEN, (byte) 0);

        if (match) {
            remainingTries = maxTries;
            blocked = false;
            return true;
        } else {
            decrementTries();
            return false;
        }
    }

    public void changePin(byte[] newPin, short offset, short length) {
        if (length < PIN_MIN_LEN || length > PIN_MAX_LEN) {
            return;
        }
        JCSystem.beginTransaction();
        try {
            RandomData rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
            rng.generateData(salt, (short) 0, SALT_LEN);
            computeHash(newPin, offset, length, pinHash, (short) 0);
            pinSet = true;
            remainingTries = maxTries;
            blocked = false;
        } finally {
            JCSystem.commitTransaction();
        }
    }

    private void decrementTries() {
        if (remainingTries > 0) {
            remainingTries--;
        }
        if (remainingTries == 0) {
            blocked = true;
        }
    }

    public short getRemainingTries() {
        return remainingTries;
    }

    public boolean isBlocked() {
        return blocked;
    }

    public void reset() {
        JCSystem.beginTransaction();
        try {
            remainingTries = maxTries;
            blocked = false;
            setDefaultPin();
        } finally {
            JCSystem.commitTransaction();
        }
    }

    private void computeHash(byte[] pin, short pinOff, short pinLen,
                              byte[] out, short outOff) {
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        // Hash: SHA-256(salt || pin)
        sha.update(salt, (short) 0, SALT_LEN);
        sha.doFinal(pin, pinOff, pinLen, out, outOff);
    }
}
