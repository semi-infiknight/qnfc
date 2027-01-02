package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.ISOException;
import javacard.framework.ISO7816;

/**
 * Memory-exhaustion guard — graceful failure on EEPROM/RAM pressure.
 *
 * Edge case: key generation or a large NDEF write can exceed free EEPROM;
 * JavaCard throws ISOException(OUT_OF_MEMORY) or the transaction aborts.
 * Without handling, the applet could be left in a half-allocated state.
 *
 * This guard checks free memory before any allocation-heavy op and returns
 * a clean SW_MEMORY_FAILURE; all partial allocations are rolled back via
 * JCSystem.abortTransaction().
 */
public class MemoryGuard {

    private static final short MIN_EEPROM_FREE = 512;  // reserve for journal + PIN
    private static final short MIN_RAM_FREE = 256;

    /** Check before alloc-heavy ops; throws clean SW if insufficient. */
    public void requireResources() {
        short eepromFree = JCSystem.getAvailableMemory(JCSystem.MEMORY_TYPE_PERSISTENT);
        short ramFree = JCSystem.getAvailableMemory(JCSystem.MEMORY_TYPE_TRANSIENT_RESET);
        if (eepromFree < MIN_EEPROM_FREE || ramFree < MIN_RAM_FREE) {
            ISOException.throwIt((short) 0x6F10); // memory failure, state clean
        }
    }

    /** Run an op inside a transaction; on any exception, abort cleanly. */
    public void atomic(Runnable op) {
        requireResources();
        JCSystem.beginTransaction();
        try {
            op.run();
            JCSystem.commitTransaction();
        } catch (Exception e) {
            JCSystem.abortTransaction(); // rolls back all writes — no partial state
            ISOException.throwIt((short) 0x6F11);
        }
    }

    public short freeEeprom() {
        return JCSystem.getAvailableMemory(JCSystem.MEMORY_TYPE_PERSISTENT);
    }

    public short freeRam() {
        return JCSystem.getAvailableMemory(JCSystem.MEMORY_TYPE_TRANSIENT_RESET);
    }

    // JavaCard has no Runnable — use a simple callback interface
    public interface Runnable { void run(); }
}
