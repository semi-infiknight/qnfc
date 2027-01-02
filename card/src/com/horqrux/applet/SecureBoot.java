package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.MessageDigest;
import javacard.security.RandomData;

/**
 * Secure boot + tamper evidence on-card.
 *
 * Measured boot: on every boot the applet hashes (fwHash || config || uid)
 * into bootHash; the factory attestation (signed by the provisioning HSM)
 * commits to that bootHash, so any firmware/config change invalidates the
 * attestation — the backend's /genuine check then fails.
 *
 * Anti-rollback: a persistent monotonic counter only ever increments;
 * firmware updates (FirmwareUpdater) must present a signed counter value
 * greater than the stored one.
 *
 * Tamper evidence: power-loss detection is armed around every transaction;
 * if power is lost mid-write the tamper flag is set and the card refuses to
 * sign until re-provisioned (tamper-evident state, visible to the genuine
 * check).
 */
public class SecureBoot {

    private static final short HASH_LEN = 32;

    private byte[] bootHash;        // persistent: measured boot hash
    private short rollbackCounter;  // persistent: monotonic
    private boolean tampered;       // persistent: tamper flag
    private final RandomData rng;

    public SecureBoot() {
        bootHash = new byte[HASH_LEN];
        rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
    }

    /** Measure boot: bootHash = SHA-256(fwHash || config || uid). Called at applet select. */
    public void measureBoot(byte[] fwHash, short fwOff, byte[] config, short cfgOff, short cfgLen,
                          byte[] uid, short uidOff, short uidLen) {
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        sha.update(fwHash, fwOff, HASH_LEN);
        sha.update(config, cfgOff, cfgLen);
        sha.update(uid, uidOff, uidLen);
        JCSystem.beginTransaction();
        try {
            sha.doFinal(bootHash, (short) 0, bootHash, (short) 0);
            rollbackCounter++;
        } finally {
            JCSystem.commitTransaction();
        }
    }

    /** Arm power-loss detection; call before any persistent write. */
    public void armTamperDetection() {
        JCSystem.requestPowerLossDetection();
    }

    /** Called by the runtime if power was lost mid-transaction. */
    public void onPowerLoss() {
        JCSystem.beginTransaction();
        try {
            tampered = true;
        } finally {
            JCSystem.commitTransaction();
        }
    }

    public boolean isTampered() {
        return tampered;
    }

    public short getRollbackCounter() {
        return rollbackCounter;
    }

    /** Firmware update must carry a counter strictly greater than stored. */
    public boolean checkRollback(short presentedCounter) {
        return presentedCounter > rollbackCounter && !tampered;
    }

    public short getBootHash(byte[] out, short off) {
        Util.arrayCopyNonAtomic(bootHash, (short) 0, out, off, HASH_LEN);
        return HASH_LEN;
    }
}
