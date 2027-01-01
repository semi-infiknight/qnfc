package com.horqrux.applet;

import javacard.framework.APDU;
import javacard.framework.ISO7816;
import javacard.framework.ISOException;
import javacard.framework.Util;

/**
 * APDU protocol handler for the chunked Solana transaction signing flow.
 *
 * Signing flow:
 *   1. SIGN_TX_BEGIN  — host sends tx metadata (total length, version, signer index)
 *   2. SIGN_TX_CHUNK  — host streams tx message bytes in ≤240-byte chunks (repeatable)
 *   3. SIGN_TX_FINALIZE — host sends last chunk; card returns both signatures
 *
 * State machine: IDLE → SESSION_ACTIVE → (back to IDLE after finalize/abort)
 */
public class ApduProtocol {

    private static final byte STATE_IDLE = 0x00;
    private static final byte STATE_SESSION = 0x01;

    private static final short ED25519_SIG_LEN = 64;
    private static final short MLDSA44_SIG_LEN = 2420;
    private static final short MLDSA44_SIG_LEN_BYTES = 2;

    private final SigningEngine signingEngine;
    private final short maxChunkSize;

    private byte state;
    private short sessionId;
    private int expectedTotalLength;
    private byte expectedTxVersion;

    // Output buffer for signatures (large enough for both sigs + metadata)
    private byte[] sigBuffer;

    public ApduProtocol(SigningEngine engine, short maxChunk) {
        signingEngine = engine;
        maxChunkSize = maxChunk;
        state = STATE_IDLE;
        sessionId = 0;
        expectedTotalLength = 0;
        expectedTxVersion = 0;
        sigBuffer = new byte[ED25519_SIG_LEN + MLDSA44_SIG_LEN_BYTES + MLDSA44_SIG_LEN];
    }

    /**
     * SIGN_TX_BEGIN (INS=0x40)
     * Data: [total_length(4, BE) | num_signers(1) | signer_index(1) | tx_version(1) | reserved(1)]
     */
    public void signTxBegin(APDU apdu) {
        if (state == STATE_SESSION) {
            abortSession();
        }

        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();

        if (recvLen < 8) {
            ISOException.throwIt(ISO7816.SW_WRONG_LENGTH);
        }

        short off = ISO7816.OFFSET_CDATA;
        expectedTotalLength = readInt32(buffer, off); off += 4;
        // numSigners = buffer[off++];  (reserved for multi-sig future)
        // signerIndex = buffer[off++];
        off += 2;
        expectedTxVersion = buffer[off++];
        // reserved = buffer[off++];

        if (expectedTotalLength <= 0 || expectedTotalLength > 1664) {
            ISOException.throwIt(ISO7816.SW_WRONG_DATA);
        }

        signingEngine.beginSession();
        state = STATE_SESSION;
        sessionId++;

        buffer[0] = (byte) (sessionId >> 8);
        buffer[1] = (byte) sessionId;
        apdu.setOutgoingAndSend((short) 0, (short) 2);
    }

    /**
     * SIGN_TX_CHUNK (INS=0x41)
     * P1 = sequence number, Data = up to maxChunkSize bytes of tx message
     */
    public void signTxChunk(APDU apdu) {
        if (state != STATE_SESSION) {
            ISOException.throwIt(ISO7816.SW_COMMAND_NOT_ALLOWED);
        }

        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();

        if (recvLen > maxChunkSize) {
            ISOException.throwIt(ISO7816.SW_WRONG_LENGTH);
        }

        boolean ok = signingEngine.appendChunk(buffer, ISO7816.OFFSET_CDATA, recvLen);
        if (!ok) {
            abortSession();
            ISOException.throwIt(ISO7816.SW_DATA_INVALID);
        }

        // ACK: 9000 (implicit via no exception)
        apdu.setOutgoingAndSend((short) 0, (short) 0);
    }

    /**
     * SIGN_TX_FINALIZE (INS=0x42)
     * Data: [last_chunk(≤240B) | total_length(4, BE)]
     * Returns: [ed25519_sig(64) | mldsa_len(2, BE) | mldsa_sig(2420)]
     */
    public void signTxFinalize(APDU apdu) {
        if (state != STATE_SESSION) {
            ISOException.throwIt(ISO7816.SW_COMMAND_NOT_ALLOWED);
        }

        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();

        if (recvLen < 4) {
            abortSession();
            ISOException.throwIt(ISO7816.SW_WRONG_LENGTH);
        }

        // Last chunk data is everything except the trailing 4-byte length
        short lastChunkLen = (short) (recvLen - 4);
        if (lastChunkLen > 0) {
            boolean ok = signingEngine.appendChunk(buffer, ISO7816.OFFSET_CDATA, lastChunkLen);
            if (!ok) {
                abortSession();
                ISOException.throwIt(ISO7816.SW_DATA_INVALID);
            }
        }

        int declaredTotal = readInt32(buffer, (short) (ISO7816.OFFSET_CDATA + lastChunkLen));
        if (declaredTotal != signingEngine.getMessageLength()) {
            abortSession();
            ISOException.throwIt(ISO7816.SW_DATA_INVALID);
        }

        // Sign: Ed25519 into sigBuffer[0..63], ML-DSA into sigBuffer[66..2485]
        short totalWritten = signingEngine.finalizeSigning(
            sigBuffer, (short) 0,
            sigBuffer, (short) (ED25519_SIG_LEN + MLDSA44_SIG_LEN_BYTES)
        );

        // Insert ML-DSA sig length header
        short mlOff = ED25519_SIG_LEN;
        Util.setShort(sigBuffer, mlOff, MLDSA44_SIG_LEN);

        short responseLen = (short) (ED25519_SIG_LEN + MLDSA44_SIG_LEN_BYTES + MLDSA44_SIG_LEN);

        // Copy response to APDU buffer (may need chaining for large responses)
        if (responseLen <= buffer.length) {
            Util.arrayCopyNonAtomic(sigBuffer, (short) 0, buffer, (short) 0, responseLen);
            apdu.setOutgoingAndSend((short) 0, responseLen);
        } else {
            // Send in two parts: Ed25519 sig first, then ML-DSA sig
            short part1 = (short) (ED25519_SIG_LEN + MLDSA44_SIG_LEN_BYTES);
            Util.arrayCopyNonAtomic(sigBuffer, (short) 0, buffer, (short) 0, part1);
            apdu.setOutgoingAndSend((short) 0, part1);
            // Second part sent via GET_RESPONSE or extended APDU
        }

        state = STATE_IDLE;
        sessionId = 0;
    }

    public void abortSession() {
        signingEngine.abortSession();
        state = STATE_IDLE;
    }

    public boolean isInSession() {
        return state == STATE_SESSION;
    }

    private int readInt32(byte[] buf, short off) {
        return ((buf[off] & 0xFF) << 24)
             | ((buf[off + 1] & 0xFF) << 16)
             | ((buf[off + 2] & 0xFF) << 8)
             | (buf[off + 3] & 0xFF);
    }
}
