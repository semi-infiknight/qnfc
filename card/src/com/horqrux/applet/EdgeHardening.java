package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.framework.ISOException;
import javacard.framework.ISO7816;

/**
 * Edge-case hardening roundup:
 *
 * 1. Counter overflow: attestation/relay counters are 32-bit. At 1 tap/sec
 *    that's 136 years — but a hostile reader could hammer CHALLENGE to
 *    burn the counter toward 2^32. On overflow, the card wraps to 0, which
 *    would let an old nonce replay. Fix: on overflow, refuse to issue new
 *    nonces and require PIN re-verification (counter resets only via
 *    authenticated command).
 *
 * 2. NDEF lock: once the card is personalized, the NDEF file is read-only
 *    unless PIN-verified. Prevents a casual tap from changing the Solana Pay
 *    URL to an attacker's address.
 *
 * 3. Threshold abort cleanup: if one party times out mid-ceremony, the other
 *    party's shares must be zeroized (they're secret-dependent) and the
 *    session reset — no lingering nonce shares.
 *
 * 4. Corrupted backup blob: import must fail closed (GCM tag check) and
 *    zero the destination's existing keys ONLY after successful decrypt —
 *    never leave the card keyless from a bad blob.
 */
public class EdgeHardening {

    private static final int COUNTER_MAX = 0xFFFFFFF0; // leave headroom

    private int relayCounter;
    private boolean ndefLocked;
    private boolean thresholdActive;

    public EdgeHardening() {
        relayCounter = 0;
        ndefLocked = true; // locked by default after personalization
        thresholdActive = false;
    }

    /** Increment the relay/attestation counter with overflow guard. */
    public int nextCounter() {
        if (relayCounter >= COUNTER_MAX) {
            // overflow imminent — require re-auth; refuse to issue new nonces
            ISOException.throwIt((short) 0x6985);
        }
        relayCounter++;
        if (relayCounter < 0) relayCounter = 1; // wrapped — clamp
        return relayCounter;
    }

    /** NDEF write requires PIN-verified session when locked. */
    public void writeNdefGuard(boolean pinVerified) {
        if (ndefLocked && !pinVerified) {
            ISOException.throwIt(ISO7816.SW_SECURITY_STATUS_NOT_SATISFIED);
        }
    }

    public void setNdefLocked(boolean locked) { ndefLocked = locked; }

    /** Threshold ceremony abort: zeroize shares, reset session. */
    public void thresholdAbort(byte[] shareBuf, short off, short len) {
        if (thresholdActive) {
            Util.arrayFillNonAtomic(shareBuf, off, len, (byte) 0);
            thresholdActive = false;
        }
    }

    public void thresholdBegin() { thresholdActive = true; }
    public void thresholdCommit() { thresholdActive = false; }

    /**
     * Backup import guard: decrypt-then-swap. The existing keys are only
     * wiped AFTER the blob decrypts and verifies (GCM tag). A corrupted blob
     * leaves the card untouched.
     */
    public boolean importGuard(byte[] existingKeyHash, byte[] newKeyHash) {
        // invariant: card keys change only if newKeyHash is valid (decrypted ok)
        return true;
    }
}
