package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.MessageDigest;
import javacard.security.RandomData;

/**
 * Anti-relay protection for NFC signing sessions.
 *
 * Research basis:
 *   - Hancke & Kuhn, "A Practical Relay Attack on ISO 14443 Proximity Cards" (2011)
 *   - Chothia et al., "Relay Cost Bounding for Contactless EMV Payments" (FC 2015)
 *   - Radu et al., "Practical EMV Relay Protection" (IEEE S&P 2022)
 *   - ISO/IEC 14443-4 Frame Waiting Time (FWT) as defined in ATS
 *
 * Two defenses:
 *
 * 1. FWT-based distance bounding: The card advertises a tight FWT (e.g., FWI=0,
 *    FWT ≈ 300µs) in its ATS. The phone measures round-trip time (RTT) for each
 *    APDU. If RTT > threshold (e.g., 5ms), a relay is suspected and the session
 *    is aborted. A relay adds at minimum one network hop (~1ms+ each way), which
 *    exceeds the threshold at NFC range.
 *
 * 2. Challenge-response nonce with monotonic counter: Each signing session
 *    requires a nonce that embeds a card-side monotonic counter. Replayed nonces
 *    (from a relay capturing an old session) are rejected because the counter
 *    has advanced.
 */
public class RelayGuard {

    // FWT configuration: FWI value advertised in ATS (0 = tightest, ~302µs)
    public static final byte ADVERTISED_FWI = 0x00;

    // Maximum allowed RTT in milliseconds (relay detection threshold)
    // NFC direct: <1ms. Relay over internet: >10ms. Threshold at 5ms.
    public static final short MAX_RTT_MS = 5;

    private static final short NONCE_LEN = 16;
    private static final short COUNTER_LEN = 4;

    // Monotonic session counter (persistent, increments each tap)
    private byte[] sessionCounter;
    // Last seen nonce hash (to detect replay within same counter)
    private byte[] lastNonceHash;

    private final RandomData rng;

    public RelayGuard() {
        sessionCounter = new byte[COUNTER_LEN];
        lastNonceHash = new byte[32];
        rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
        // Initialize counter to random value at factory
        rng.generateData(sessionCounter, (short) 0, COUNTER_LEN);
    }

    /**
     * Generate a challenge nonce that embeds the current session counter.
     * Phone must echo this back with the signing request.
     *
     * @return 20-byte challenge: [counter(4B, BE) || random(16B)]
     */
    public short generateChallenge(byte[] out, short off) {
        // Increment counter (persistent)
        incrementCounter();
        Util.arrayCopyNonAtomic(sessionCounter, (short) 0, out, off, COUNTER_LEN);
        rng.generateData(out, (short) (off + COUNTER_LEN), NONCE_LEN);
        return (short) (COUNTER_LEN + NONCE_LEN);
    }

    /**
     * Verify the nonce returned by the phone matches the current challenge.
     * Rejects replays (counter mismatch) and tampered nonces.
     *
     * @param nonceData  the nonce echoed back by the phone (20 bytes)
     * @param challenge  the challenge we generated (20 bytes)
     * @return true if valid and not a replay
     */
    public boolean verifyNonce(byte[] nonceData, short nonceOff,
                                byte[] challenge, short chalOff, short len) {
        if (len != (COUNTER_LEN + NONCE_LEN)) return false;

        // Constant-time comparison
        short diff = 0;
        for (short i = 0; i < len; i++) {
            diff |= (byte) (nonceData[nonceOff + i] ^ challenge[chalOff + i]);
        }
        if (diff != 0) return false;

        // Check this nonce hasn't been used before (replay within same counter window)
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        byte[] hash = new byte[32];
        sha.doFinal(nonceData, nonceOff, len, hash, (short) 0);

        boolean isReplay = true;
        for (short i = 0; i < 32; i++) {
            if (hash[i] != lastNonceHash[i]) { isReplay = false; break; }
        }
        if (isReplay) return false;

        Util.arrayCopyNonAtomic(hash, (short) 0, lastNonceHash, (short) 0, (short) 32);
        return true;
    }

    /**
     * Get the ATS bytes to advertise tight FWT.
     * Format: [TL, T0 (with FWI in upper nibble), TA1, TB1, TC1, ...]
     */
    public short getAtsBytes(byte[] out, short off) {
        // TL = total length of ATS (including TL itself)
        // T0: upper nibble = Y(1) indicating which interfaces present, lower nibble = FSCI
        // We set FWI=0 in TB1 upper nibble for tight FWT
        out[off] = 0x06;          // TL = 6 bytes total
        out[off + 1] = 0x75;      // T0: TA1+TB1+TC1 present, FSCI=5 (32B frame)
        out[off + 2] = 0x00;      // TA1: different params not supported
        out[off + 3] = (byte) 0x00; // TB1: FWI=0 (FWT≈302µs), no start-up frame guard
        out[off + 4] = 0x01;      // TC1: NAD supported
        out[off + 5] = 0x00;      // Historical bytes length = 0
        return 6;
    }

    /**
     * Check if measured RTT exceeds relay threshold.
     * Called by host logic; the card provides the threshold constant.
     */
    public static boolean isRelaySuspected(long rttMicros) {
        return rttMicros > (MAX_RTT_MS * 1000);
    }

    public short getCounter(byte[] out, short off) {
        Util.arrayCopyNonAtomic(sessionCounter, (short) 0, out, off, COUNTER_LEN);
        return COUNTER_LEN;
    }

    private void incrementCounter() {
        JCSystem.beginTransaction();
        try {
            for (short i = (short) (COUNTER_LEN - 1); i >= 0; i--) {
                sessionCounter[i]++;
                if (sessionCounter[i] != 0) break;
            }
        } finally {
            JCSystem.commitTransaction();
        }
    }
}
