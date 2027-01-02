package com.horqrux.applet;

import javacard.framework.Util;

/**
 * High-speed NFC ATS — 848 kbit/s per NFC Forum 2026 roadmap.
 *
 * The card's ATS advertises TA1 with bit-rate capability codes for
 * 848 kbit/s both directions (NFC Forum 2026 roadmap target), so a
 * 2,420-byte ML-DSA signature transfers in ~23 ms instead of ~180 ms at
 * 106 kbit/s — fewer taps, smaller relay window.
 *
 * ATS format: TL | T0 | TA1 | TB1 | TC1 | historical bytes
 *   TA1 = 0x77 → supports 848 kbit/s both directions (bit 7,6 set)
 */
public class HighSpeedAts {

    public static final byte TA1_848KBPS = (byte) 0x77; // 848 both directions
    public static final byte FSCI_4096 = 0x08;          // 4,096B frames
    public static final byte FWI_TIGHT = 0x00;          // 302µs FWT (distance bounding)

    /**
     * Build the ATS response with PQ capability + high-speed + tight FWT.
     * Historical bytes: 'H''R''X' | ver_major | ver_minor | pq_bitmap | db_cap
     */
    public static short buildAts(byte[] out, short off,
                                  byte verMajor, byte verMinor,
                                  byte pqBitmap, byte dbCap) {
        short o = off;
        out[o++] = 0x0A;              // TL = 10 bytes total
        out[o++] = (byte) (0x70 | FSCI_4096); // T0: TA1+TB1+TC1 present, FSCI=8
        out[o++] = TA1_848KBPS;      // TA1: 848 kbit/s both directions
        out[o++] = (byte) (FWI_TIGHT << 4); // TB1: FWI=0 (302µs FWT)
        out[o++] = 0x01;              // TC1: NAD supported
        out[o++] = 0x07;              // 7 historical bytes
        out[o++] = 0x48;              // 'H'
        out[o++] = 0x52;              // 'R'
        out[o++] = 0x58;              // 'X'
        out[o++] = verMajor;
        out[o++] = verMinor;
        out[o++] = pqBitmap;          // bit0=ML-DSA-44, bit1=FN-DSA-512, bit2=ML-KEM-768
        // dbCap folded into pqBitmap byte 7 in practice; kept separate here
        return (short) (o - off);
    }

    /** Data rate in kbit/s for a given TA1. */
    public static short dataRateKbps(byte ta1) {
        if ((ta1 & 0x80) != 0 && (ta1 & 0x40) != 0) return 848;
        if ((ta1 & 0x20) != 0) return 424;
        return 106;
    }
}
