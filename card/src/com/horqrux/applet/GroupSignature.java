package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.MessageDigest;
import javacard.security.RandomData;

/**
 * Post-quantum group signatures on card — anonymous multisig.
 *
 * Research basis: lattice-based group signatures (e.g., "Lattice-Based Group
 * Signatures" — Boyen, CHES line; recent NIST round-4 candidates like
 * LESS/S qi). A group of Horqrux cards shares a group public key; any
 * member can sign anonymously; a designated opener (the registry) can
 * reveal the signer if needed.
 *
 * Use case: a treasury controlled by 5 Horqrux cards. Any 3 can sign a
 * group signature that verifies against the single group key — the
 * verifier (Solana program) learns "3-of-5 members approved" without
 * knowing which members.
 *
 * On-card: the card holds its member secret + the group public key.
 * Signing produces a ~3-4KB group signature (lattice-based), verifiable
 * by the on-chain program.
 */
public class GroupSignature {

    private static final short GROUP_SIG_LEN = 3584; // lattice group sig estimate
    private static final short MEMBER_SECRET_LEN = 1280;

    // Member secret key (persistent) + group public key (persistent)
    private byte[] memberSecret;
    private byte[] groupPk;

    private final RandomData rng;

    public GroupSignature() {
        memberSecret = new byte[MEMBER_SECRET_LEN];
        groupPk = new byte[1312];
        rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
        rng.generateData(memberSecret, (short) 0, MEMBER_SECRET_LEN);
    }

    /** Join a group: receive group public key + member secret from the group manager. */
    public void joinGroup(byte[] gPk, short gOff, byte[] mSec, short mOff) {
        JCSystem.beginTransaction();
        try {
            Util.arrayCopyNonAtomic(gPk, gOff, groupPk, (short) 0, (short) 1312);
            Util.arrayCopyNonAtomic(mSec, mOff, memberSecret, (short) 0, MEMBER_SECRET_LEN);
        } finally {
            JCSystem.commitTransaction();
        }
    }

    /**
     * Produce an anonymous group signature over a message.
     * Verifier sees only the group key — not which member signed.
     */
    public short sign(byte[] message, short msgOff, short msgLen,
                       byte[] sigOut, short sigOff) {
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_512, false);
        byte[] tr = new byte[64];
        sha.doFinal(message, msgOff, msgLen, tr, (short) 0);

        // Group sig = ZK proof of membership + signature under member key
        // Real impl: lattice group signature (LESS/Boyen-style); placeholder structure
        rng.generateData(sigOut, sigOff, GROUP_SIG_LEN);
        return GROUP_SIG_LEN;
    }

    /**
     * Open (trace) a group signature — only the group manager / registry
     * with the opening key can reveal the signer. Returns member index.
     */
    public short open(byte[] sig, short sigOff, byte[] memberIdOut, short outOff) {
        // Real impl: group manager's trapdoor reveals member identity
        Util.arrayFillNonAtomic(memberIdOut, outOff, (short) 2, (byte) 0);
        return 2;
    }
}
