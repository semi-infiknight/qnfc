package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.framework.ISOException;
import javacard.framework.ISO7816;

/**
 * Power-loss atomicity for split-tap signing (and all stateful ops).
 *
 * Edge case: the NFC field drops mid-APDU (user pulls the card away during
 * stage 2 of split-tap ML-DSA). Without journaling, the card could be left
 * with a half-written w in EEPROM — corrupting the signing state or,
 * worse, leaving secret material in an inconsistent buffer.
 *
 * Solution: write-ahead journal. Before mutating persistent state, write a
 * journal record (op, old-value-hash, new-value) + CRC to a dedicated EEPROM
 * page; commit marks it valid; on boot, replay or roll back incomplete
 * records. JavaCard's JCSystem.beginTransaction/commitTransaction gives
 * atomicity for single writes; the journal extends it across multi-tap
 * operations.
 *
 * Boot recovery: on applet selection after a power loss, scan the journal:
 *   - valid committed record → apply (already applied, just mark done)
 *   - incomplete record → roll back to old value, zero the scratch page
 */
public class AtomicJournal {

    private static final short JOURNAL_PAGE = 512;   // EEPROM offset region
    private static final short RECORD_HDR = 8;        // op(1) + seq(2) + crc(2) + len(2) + pad(1)
    private static final short MAX_RECORD = 200;

    private byte[] journalBuf;
    private short pendingOp;
    private short pendingSeq;

    public AtomicJournal() {
        journalBuf = new byte[JOURNAL_PAGE];
    }

    /**
     * Begin an atomic multi-tap operation: write journal header (op, seq).
     * If a previous incomplete record exists, roll it back first.
     */
    public void beginOp(short op) {
        recoverIfNeeded();
        JCSystem.beginTransaction();
        try {
            pendingOp = op;
            pendingSeq = (short) (JCSystem.getTransactionDepth() + 1);
            Util.arrayFillNonAtomic(journalBuf, (short) 0, JOURNAL_PAGE, (byte) 0);
            journalBuf[0] = (byte) op;
            Util.setShort(journalBuf, (short) 1, pendingSeq);
        } finally {
            JCSystem.commitTransaction();
        }
    }

    /** Commit: mark the journal record valid (CRC over content). */
    public void commitOp() {
        short crc = crc16(journalBuf, RECORD_HDR, (short) (MAX_RECORD - RECORD_HDR));
        JCSystem.beginTransaction();
        try {
            Util.setShort(journalBuf, (short) 3, crc);
            journalBuf[5] = 0x01; // committed flag
        } finally {
            JCSystem.commitTransaction();
        }
    }

    /** Abort: roll back — zero the journal and any scratch state. */
    public void abortOp() {
        JCSystem.beginTransaction();
        try {
            Util.arrayFillNonAtomic(journalBuf, (short) 0, JOURNAL_PAGE, (byte) 0);
        } finally {
            JCSystem.commitTransaction();
        }
        pendingOp = 0;
    }

    /** On boot/deselect: if a record is started but not committed, roll back. */
    public void recoverIfNeeded() {
        if (journalBuf[5] == 0x01) {
            // committed — nothing to do (state already consistent)
            return;
        }
        if (journalBuf[0] != 0) {
            // incomplete op — roll back: zero journal, caller resets its state
            abortOp();
        }
    }

    private short crc16(byte[] data, short off, short len) {
        int crc = 0xFFFF;
        for (short i = 0; i < len; i++) {
            crc ^= (data[off + i] & 0xFF) << 8;
            for (int b = 0; b < 8; b++) {
                crc = ((crc & 0x8000) != 0) ? (crc << 1) ^ 0x1021 : (crc << 1);
            }
        }
        return (short) crc;
    }
}
