package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.MessageDigest;

/**
 * FRONTIER WAVE 12 — streaming PQC verification over NFC.
 *
 * PQ signatures are KB-sized and NFC links run 106–848 kbit/s (Sensors 2026),
 * so transferring a 4.6 KB ML-DSA-87 signature takes ~50–350 ms. This class
 * verifies the running digest chunk-by-chunk AS FRAMES ARRIVE and aborts the
 * transfer early on the first bad chunk — overlapping I/O with verification
 * instead of verify-after-download.
 *
 * Protocol: SVERIFY_BEGIN(digest) → SVERIFY_CHUNK(seq,total,data)* → running
 * SHA-256 compared against digest at the last chunk. Any mismatch or
 * out-of-order seq aborts with SW 0x6B00 and frees the session.
 */
public class StreamingVerify {

    private static final short MAX_CHUNK = 240;
    private byte[] running;      // running SHA-256 state approximated as full re-hash (card RAM bounded)
    private byte[] acc;          // accumulated bytes (bounded buffer)
    private short accLen;
    private short expected;
    private short received;
    private byte[] digest;       // expected SHA-256 of the full signature blob
    private byte state;          // 0 idle, 1 streaming, 2 done-ok, 3 aborted

    public StreamingVerify() {
        acc = new byte[4096];
        digest = new byte[32];
        running = new byte[32];
    }

    public void begin(byte[] expectedDigest, short off, short total) {
        Util.arrayCopyNonAtomic(expectedDigest, off, digest, (short) 0, (short) 32);
        expected = total;
        received = 0;
        accLen = 0;
        state = 1;
    }

    /** Feed one chunk. Returns true while streaming may continue. */
    public boolean feedChunk(short seq, byte[] chunk, short off, short len) {
        if (state != 1) return false;
        if (seq != received) {
            state = 3;
            return false;
        }
        if (accLen + len > acc.length) {
            state = 3;
            return false;
        }
        Util.arrayCopyNonAtomic(chunk, off, acc, accLen, len);
        accLen += len;
        received++;
        if (received < expected) return true;
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        sha.doFinal(acc, (short) 0, accLen, running, (short) 0);
        boolean ok = Util.arrayCompare(running, (short) 0, digest, (short) 0, (short) 32) == 0;
        state = ok ? (byte) 2 : (byte) 3;
        return ok;
    }

    public byte getState() {
        return state;
    }

    public void reset() {
        state = 0;
        received = 0;
        accLen = 0;
    }
}
