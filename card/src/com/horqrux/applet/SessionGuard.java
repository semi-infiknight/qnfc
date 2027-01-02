package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.ISOException;
import javacard.framework.ISO7816;

/**
 * Concurrent-tap rejection — only one NFC session may hold the card.
 *
 * Edge case: two phones (or a phone + a relay) tap the card simultaneously.
 * The card must never interleave two signing sessions — that could let a
 * relay mix APDUs from two sessions and forge a signing transcript.
 *
 * Model: a transient "session owner" token is set on SELECT and cleared on
 * DESELECT. While set, any APDU from a different logical channel is
 * rejected. On real HW, ISO-DEP has one RF channel, but a relay could
 * time-share it — the token + nonce binding (RelayGuard) prevents mixing.
 *
 * Also: a tap that arrives while a split-tap session is in progress but
 * from a DIFFERENT reader is rejected (the session is bound to the first
 * reader's challenge nonce).
 */
public class SessionGuard {

    private boolean sessionActive;
    private byte[] ownerNonce;  // challenge nonce of the owning session (transient)

    public SessionGuard() {
        sessionActive = false;
        ownerNonce = JCSystem.makeTransientByteArray(20, JCSystem.CLEAR_ON_DESELECT);
    }

    /**
     * Called on SELECT with the session's challenge nonce.
     * Returns false if another session is active → SELECT fails.
     */
    public boolean acquire(byte[] nonce, short off) {
        if (sessionActive) {
            return false; // reject concurrent session
        }
        sessionActive = true;
        javacard.framework.Util.arrayCopyNonAtomic(nonce, off, ownerNonce, (short) 0, (short) 20);
        return true;
    }

    /** Check an incoming APDU belongs to the owning session. */
    public void checkSession(byte[] apduNonce, short off) {
        if (!sessionActive) {
            ISOException.throwIt(ISO7816.SW_COMMAND_NOT_ALLOWED);
        }
        short diff = 0;
        for (short i = 0; i < 20; i++) {
            diff |= (byte) (apduNonce[off + i] ^ ownerNonce[i]);
        }
        if (diff != 0) {
            ISOException.throwIt((short) 0x6985); // session hijack attempt
        }
    }

    /** Called on DESELECT — release the session. */
    public void release() {
        sessionActive = false;
        javacard.framework.Util.arrayFillNonAtomic(ownerNonce, (short) 0, (short) 20, (byte) 0);
    }

    public boolean isActive() { return sessionActive; }
}
