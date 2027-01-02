package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;

/**
 * Dynamic NDEF (NFC Data Exchange Format) manager for the Horqrux card.
 *
 * The card emulates an NFC Forum Type 4 Tag. Its NDEF record contains a
 * Solana Pay URL (solana:<address>?amount=X&label=Y) that any phone can read
 * by tapping — no app required. The URL is dynamically updatable via APDU,
 * so the card can rotate addresses, set payment amounts, or switch between
 * "receive" and "pay" modes.
 *
 * NDEF Type 4 Tag structure:
 *   - CC file (Capability Container): fixed, 15 bytes
 *   - NDEF file: TLV-wrapped NDEF message containing one URI record
 *
 * URI record: [NDEF header(3B) | URI identifier code(1B) | URI payload]
 *   URI identifier 0x04 = "https://"  → we use 0x00 (no prefix) for solana:
 */
public class NdefManager {

    private static final short MAX_NDEF_SIZE = 512;
    private static final short CC_FILE_LEN = 15;
    private static final short URI_ID_NONE = 0x00;

    // CC file (persistent, fixed content for Type 4 Tag v2.0, 512B NDEF)
    private static final byte[] CC_FILE = {
        0x00, 0x0F,       // CC Length = 15
        0x20,             // Mapping Version 2.0
        0x00, 0x04,       // MLe = 1024 bytes max NDEF
        0x00, 0x04,       // MLc = 1024 bytes max APDU
        0x07, 0x04, 0x09, 0x6E, 0x46, 0x44, 0x46, 0x02  // NDEF File Control TLV
    };

    // NDEF message buffer (persistent)
    private byte[] ndefFile;
    private short ndefLen;

    public NdefManager() {
        ndefFile = new byte[MAX_NDEF_SIZE];
        ndefLen = 0;
        // Default: empty NDEF (just end TLV)
        setDefaultNdef();
    }

    private void setDefaultNdef() {
        // Default NDEF: single URI record pointing at the Horqrux site
        byte[] url = "https://horqrux.io".getBytes();
        JCSystem.beginTransaction();
        try {
            ndefLen = buildUriRecord(ndefFile, (short) 0, url, (short) 0, (short) url.length);
        } finally {
            JCSystem.commitTransaction();
        }
    }

    /**
     * Set the NDEF record to a Solana Pay URL.
     *
     * Example: "solana:7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU?amount=0.1&label=Horqrux"
     *
     * @param url    the full Solana Pay URL bytes (UTF-8)
     * @param urlLen length of the URL
     */
    public void setSolanaPayUrl(byte[] url, short urlOff, short urlLen) {
        if (urlLen > (MAX_NDEF_SIZE - 8)) return;
        JCSystem.beginTransaction();
        try {
            ndefLen = buildUriRecord(ndefFile, (short) 0, url, urlOff, urlLen);
        } finally {
            JCSystem.commitTransaction();
        }
    }

    /**
     * Get the raw NDEF file for reading via Type 4 Tag READ command.
     */
    public short getNdefFile(byte[] out, short off) {
        Util.arrayCopyNonAtomic(ndefFile, (short) 0, out, off, ndefLen);
        return ndefLen;
    }

    public short getNdefLen() { return ndefLen; }

    public short getCcFile(byte[] out, short off) {
        Util.arrayCopyNonAtomic(CC_FILE, (short) 0, out, off, CC_FILE_LEN);
        return CC_FILE_LEN;
    }

    /**
     * Build an NDEF message containing a single URI record.
     *
     * NDEF Message: [NDEF TLV(0x03) | length | NDEF Record | Terminator TLV(0xFE)]
     * NDEF Record:  [header | type_len | payload_len | type("U") | URI_id | URI]
     */
    private short buildUriRecord(byte[] out, short off, byte[] uri, short uriOff, short uriLen) {
        short start = off;

        // NDEF Record header
        // MB=1, ME=1, SR=1 (short record, single record) → 0xD1
        out[off++] = (byte) 0xD1;
        out[off++] = 0x01;              // Type length = 1 ("U")
        // Payload length (1 byte if < 256, else 3 bytes)
        short payloadLen = (short) (1 + uriLen); // URI id (1B) + URI
        out[off++] = (byte) payloadLen;  // SR=1, so 1-byte length
        out[off++] = 0x55;              // Type = "U" (URI)
        out[off++] = URI_ID_NONE;       // No URI prefix abbreviation
        Util.arrayCopyNonAtomic(uri, uriOff, out, off, uriLen);
        off += uriLen;

        short recordLen = (short) (off - start);

        // Wrap in NDEF TLV
        short msgStart = (short) (start - 2);
        out[msgStart] = 0x03;           // NDEF Message TLV tag
        out[msgStart + 1] = (byte) recordLen; // Length
        // Move record to after TLV header
        // (In practice, build in-place: TLV header then record)

        // Terminator TLV
        out[off++] = (byte) 0xFE;

        return (short) (off - start);
    }

    private short buildUriRecord(byte[] out, short off, String uri, short uriLen) {
        byte[] uriBytes = new byte[uriLen];
        for (short i = 0; i < uriLen; i++) {
            uriBytes[i] = (byte) uri.charAt(i);
        }
        return buildUriRecord(out, off, uriBytes, (short) 0, uriLen);
    }
}
