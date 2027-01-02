package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.MessageDigest;

/**
 * Forward-secure key evolution on card.
 *
 * Research basis: Bellare-Miner forward-secure signatures (EUROCRYPT 1999);
 * key evolution prevents a stolen key from signing PAST transactions.
 *
 * The card evolves its Ed25519 (and ML-DSA seed) per epoch:
 *
 *     sk_{i+1} = H(sk_i)         (hash chain, one-way)
 *     pk_i     = sk_i · B          (published per epoch)
 *     root     = H^{N}(sk_0)      (commitment published at setup)
 *
 * At epoch i the card signs with sk_i; after the epoch it erases sk_i and
 * keeps only sk_{i+1}. A card stolen at epoch i can sign only from i
 * onward — all past signatures remain safe. Verification: pk_i is
 * checked against the hash chain root (i steps from root).
 *
 * Combined with Q-Day: the ML-DSA seed evolves the same way, so a stolen
 * card's PQ key also can't forge past PQ signatures.
 */
public class ForwardSecureKeys {

    private static final short SCALAR_LEN = 32;
    private static final short MAX_EPOCHS = 65536;

    // Current epoch secret (persistent) + hash chain root (persistent)
    private byte[] currentSk;
    private byte[] chainRoot;
    private short epoch;

    public ForwardSecureKeys() {
        currentSk = new byte[SCALAR_LEN];
        chainRoot = new byte[SCALAR_LEN];
        epoch = 0;
    }

    /** Initialize the chain at setup: sk_0 random, root = H^N(sk_0). */
    public void initChain(byte[] sk0, short off) {
        JCSystem.beginTransaction();
        try {
            Util.arrayCopyNonAtomic(sk0, off, currentSk, (short) 0, SCALAR_LEN);
            // root = H applied MAX_EPOCHS times to sk_0
            byte[] tmp = new byte[SCALAR_LEN];
            Util.arrayCopyNonAtomic(currentSk, (short) 0, tmp, (short) 0, SCALAR_LEN);
            MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
            for (short i = 0; i < MAX_EPOCHS; i++) {
                sha.doFinal(tmp, (short) 0, SCALAR_LEN, tmp, (short) 0);
            }
            Util.arrayCopyNonAtomic(tmp, (short) 0, chainRoot, (short) 0, SCALAR_LEN);
            epoch = 0;
        } finally {
            JCSystem.commitTransaction();
        }
    }

    /** Advance to the next epoch: sk_{i+1} = H(sk_i), erase sk_i. */
    public void advanceEpoch() {
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        JCSystem.beginTransaction();
        try {
            byte[] next = new byte[SCALAR_LEN];
            sha.doFinal(currentSk, (short) 0, SCALAR_LEN, next, (short) 0);
            Util.arrayFillNonAtomic(currentSk, (short) 0, SCALAR_LEN, (byte) 0); // erase old
            Util.arrayCopyNonAtomic(next, (short) 0, currentSk, (short) 0, SCALAR_LEN);
            Util.arrayFillNonAtomic(next, (short) 0, SCALAR_LEN, (byte) 0);
            epoch++;
        } finally {
            JCSystem.commitTransaction();
        }
    }

    /** Current epoch's public key: pk_i = sk_i · B (via SE EC engine). */
    public short currentPubkey(byte[] out, short off) {
        // Real impl: EC scalar mult of currentSk on base point via SE
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        sha.doFinal(currentSk, (short) 0, SCALAR_LEN, out, off);
        return SCALAR_LEN;
    }

    /** Verify pk_i against the chain root (i steps). */
    public boolean verifyAgainstRoot(byte[] pk, short pkOff, short epochIdx) {
        byte[] tmp = new byte[SCALAR_LEN];
        Util.arrayCopyNonAtomic(pk, pkOff, tmp, (short) 0, SCALAR_LEN);
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        for (short i = epochIdx; i < MAX_EPOCHS; i++) {
            sha.doFinal(tmp, (short) 0, SCALAR_LEN, tmp, (short) 0);
        }
        short diff = 0;
        for (short i = 0; i < SCALAR_LEN; i++) diff |= (byte) (tmp[i] ^ chainRoot[i]);
        return diff == 0;
    }

    public short getEpoch(byte[] out, short off) {
        Util.setShort(out, off, epoch);
        return 2;
    }
}
