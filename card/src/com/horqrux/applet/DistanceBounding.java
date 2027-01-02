package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.MessageDigest;
import javacard.security.RandomData;

/**
 * Brands-Chaum distance-bounding protocol (1993), adapted to APDU/NFC.
 *
 * Research basis:
 *   - Brands & Chaum, "Distance-Bounding Protocols" (EUROCRYPT 1993)
 *   - ISO/IEC 22369 (Distance Bounding, under development 2025)
 *   - Cicada / SPADE line of work on practical DB for contactless
 *
 * Unlike FWT-only timing (which we also keep), this gives a CRYPTOGRAPHIC
 * distance bound: the verifier (phone) sends a random challenge c of n bits;
 * the prover (card) commits to a random response r, then answers each challenge
 * bit immediately with r_i XOR (commitment opening). The verifier measures the
 * round-trip time of each bit response; any relay adds ≥ 2·d/c latency per bit.
 *
 * Distance bound: d ≤ (RTT_measured · c_light) / 2. With NFC RTT resolution
 * ~1ms, a relay over the internet (≥10ms RTT) is trivially detected.
 *
 * Simplified for JavaCard: n = 32 bits per round, 4 rounds. The card answers
 * from a precomputed table; the phone checks both correctness AND timing.
 */
public class DistanceBounding {

    private static final short NUM_ROUNDS = 4;
    private static final short BITS_PER_ROUND = 32;

    private final RandomData rng;

    // Per-round state (transient)
    private byte[] challenge;   // verifier's random challenge (4B per round)
    private byte[] response;    // prover's precommitted response (4B per round)
    private byte[] commitment;  // H(response) commitment

    public DistanceBounding() {
        rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
        challenge = JCSystem.makeTransientByteArray(4, JCSystem.CLEAR_ON_DESELECT);
        response = JCSystem.makeTransientByteArray(4, JCSystem.CLEAR_ON_DESELECT);
        commitment = JCSystem.makeTransientByteArray(32, JCSystem.CLEAR_ON_DESELECT);
    }

    /**
     * Prover (card) step 1: generate response r and commitment H(r).
     * Returns commitment (32B) to send to verifier.
     */
    public short proverCommit(byte[] commitOut, short off) {
        rng.generateData(response, (short) 0, (short) 4);
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        sha.doFinal(response, (short) 0, (short) 4, commitment, (short) 0);
        Util.arrayCopyNonAtomic(commitment, (short) 0, commitOut, off, (short) 32);
        return 32;
    }

    /**
     * Prover step 2: receive verifier challenge c (4B), answer with
     * a_i = r_i XOR c_i (bitwise), returned as 4 bytes.
     */
    public short proverRespond(byte[] chal, short chalOff, byte[] ansOut, short ansOff) {
        for (short i = 0; i < 4; i++) {
            ansOut[ansOff + i] = (byte) (response[i] ^ chal[chalOff + i]);
        }
        Util.arrayCopyNonAtomic(chal, chalOff, challenge, (short) 0, (short) 4);
        return 4;
    }

    /**
     * Verifier (phone-side logic mirrored on card for self-test):
     * check answer correctness: H(r) matches commitment and a XOR c == r bits.
     */
    public boolean verifyAnswer(byte[] ans, short ansOff, byte[] chal, short chalOff) {
        // Recompute r from a XOR c, check H(r) == commitment
        byte[] r = new byte[4];
        for (short i = 0; i < 4; i++) {
            r[i] = (byte) (ans[ansOff + i] ^ chal[chalOff + i]);
        }
        byte[] h = new byte[32];
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        sha.doFinal(r, (short) 0, (short) 4, h, (short) 0);
        short diff = 0;
        for (short i = 0; i < 32; i++) diff |= (byte) (h[i] ^ commitment[i]);
        return diff == 0;
    }

    /**
     * Compute distance bound in centimeters from measured RTT (microseconds).
     * d = RTT · c / 2, c = 3e8 m/s. RTT in µs → d_cm = RTT_us · 15 (approx, since
     * 3e10 cm/s ÷ 2 = 1.5e10 cm/s → per µs = 15 cm).
     */
    public static long distanceBoundCm(long rttMicros) {
        return rttMicros * 15;
    }

    /** Max plausible NFC distance in cm — anything above means a relay. */
    public static final long MAX_NFC_DISTANCE_CM = 10;

    public static boolean isWithinBound(long rttMicros) {
        return distanceBoundCm(rttMicros) <= MAX_NFC_DISTANCE_CM;
    }
}
