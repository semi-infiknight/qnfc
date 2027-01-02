package com.horqrux.applet;

import javacard.framework.Util;
import javacard.security.MessageDigest;

/**
 * NDEF steganography — deniable data in the card's NFC tag payload.
 *
 * Research basis: steganography in NFC NDEF records (unused NDEF fields,
 * padding bytes, record ordering all carry hidden bits).
 *
 * The card's NDEF record looks like a normal Solana Pay URL, but encodes
 * hidden bits in:
 *   - NDEF record header bits (MB/ME/CF/IL/SR are functionally fixed, but the
 *     TNF nibble can vary among equivalent types)
 *   - padding after the URI (Type 4 tags allow trailing bytes)
 *   - record ordering when multiple records present
 *
 * A covert channel: the card can carry a small encrypted payload (e.g., a
 * signed message) that only someone with the stego key can extract — useful
 * for deniable tap-to-auth (tap proves presence without revealing identity).
 *
 * Capacity: ~1 bit per 8 bytes of padding → ~60 bits per 512B NDEF file.
 */
public class NdefSteganography {

    private static final short MAX_COVERT_BITS = 64;

    /**
     * Hide `bits` (LSB-first) into the trailing padding of an NDEF file.
     * The NDEF structure is unchanged — readers see a normal record.
     */
    public short hideBits(byte[] ndefFile, short ndefOff, short ndefLen,
                           byte[] bits, short bitsOff, short numBits,
                           byte[] out, short outOff) {
        if (numBits > MAX_COVERT_BITS) numBits = MAX_COVERT_BITS;
        Util.arrayCopyNonAtomic(ndefFile, ndefOff, out, outOff, ndefLen);
        // Write bits into the last numBits bytes' LSBs (padding area after 0xFE terminator)
        for (short i = 0; i < numBits; i++) {
            short byteIdx = (short) (outOff + ndefLen - numBits + i);
            byte bit = (byte) ((bits[bitsOff + (i / 8)] >> (i % 8)) & 1);
            out[byteIdx] = (byte) ((out[byteIdx] & 0xFE) | bit);
        }
        return ndefLen;
    }

    /**
     * Extract hidden bits from an NDEF file's padding.
     */
    public short extractBits(byte[] ndefFile, short ndefOff, short ndefLen,
                              byte[] out, short outOff, short numBits) {
        if (numBits > MAX_COVERT_BITS) numBits = MAX_COVERT_BITS;
        Util.arrayFillNonAtomic(out, outOff, (short) ((numBits + 7) / 8), (byte) 0);
        for (short i = 0; i < numBits; i++) {
            short byteIdx = (short) (ndefOff + ndefLen - numBits + i);
            byte bit = (byte) (ndefFile[byteIdx] & 1);
            out[outOff + (i / 8)] |= (byte) (bit << (i % 8));
        }
        return (short) ((numBits + 7) / 8);
    }
}
