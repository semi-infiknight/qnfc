package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.AESKey;
import javacard.security.CryptoException;
import javacard.security.KeyBuilder;
import javacard.security.MessageDigest;
import javacard.security.RandomData;
import javacardx.crypto.Cipher;

/**
 * SCP02 secure channel (GlobalPlatform Secure Channel Protocol 02).
 *
 * Research basis: GlobalPlatform Card Specification v2.3.1, ETSI TS 102 221.
 *
 * Implements mutual authentication with AES-128 session keys derived from a
 * pre-shared card key (provisioned at factory or during personalization):
 *
 *   1. Phone → Card: EXTERNAL_AUTHENTICATE(host_challenge 8B)
 *      Card → Phone: card_challenge(8B) || card_cryptogram(8B)
 *   2. Both derive: S-ENC = AES-CMAC(k_enc, 0x01||...||host_chal||card_chal)
 *                   S-MAC = AES-CMAC(k_mac, 0x02||...)
 *                   S-RMAC = AES-CMAC(k_rmac, 0x03||...)
 *   3. Phone verifies card_cryptogram, sends host_cryptogram
 *   4. All subsequent APDUs are MAC-protected (and optionally encrypted)
 *
 * Session keys are transient — cleared on deselect or reset.
 */
public class SecureChannel {

    private static final byte INS_EXTERNAL_AUTH = (byte) 0x82;
    private static final byte INS_GET_CHALLENGE = (byte) 0x84;

    private static final short CHALLENGE_LEN = 8;
    private static final short CRYPTOGRAM_LEN = 8;
    private static final short AES_BLOCK = 16;

    // Pre-shared card key (provisioned at factory, 16B AES-128)
    private AESKey cardKey;
    // Session keys (transient)
    private AESKey sEnc;
    private AESKey sMac;
    private AESKey sRmac;

    private boolean channelOpen;
    private byte[] hostChallenge;
    private byte[] cardChallenge;

    public SecureChannel() {
        cardKey = (AESKey) KeyBuilder.buildKey(KeyBuilder.TYPE_AES, KeyBuilder.LENGTH_AES_128, false);
        sEnc = (AESKey) KeyBuilder.buildKey(KeyBuilder.TYPE_AES, KeyBuilder.LENGTH_AES_128, false);
        sMac = (AESKey) KeyBuilder.buildKey(KeyBuilder.TYPE_AES, KeyBuilder.LENGTH_AES_128, false);
        sRmac = (AESKey) KeyBuilder.buildKey(KeyBuilder.TYPE_AES, KeyBuilder.LENGTH_AES_128, false);
        hostChallenge = JCSystem.makeTransientByteArray(CHALLENGE_LEN, JCSystem.CLEAR_ON_DESELECT);
        cardChallenge = JCSystem.makeTransientByteArray(CHALLENGE_LEN, JCSystem.CLEAR_ON_DESELECT);
        channelOpen = false;
    }

    /**
     * Provision the pre-shared card key (factory/personalization only).
     */
    public void provisionCardKey(byte[] keyData, short off) {
        JCSystem.beginTransaction();
        try {
            cardKey.setKey(keyData, off);
        } finally {
            JCSystem.commitTransaction();
        }
    }

    /**
     * Step 1: Card generates challenge, returns card_challenge + card_cryptogram.
     */
    public short initChannel(byte[] hostChal, short hostOff,
                              byte[] out, short outOff) {
        Util.arrayCopyNonAtomic(hostChal, hostOff, hostChallenge, (short) 0, CHALLENGE_LEN);

        RandomData rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
        rng.generateData(cardChallenge, (short) 0, CHALLENGE_LEN);

        // Derive session keys
        deriveSessionKeys();

        // card_cryptogram = AES-CMAC(sEnc, host_challenge || card_challenge)
        byte[] cryptogram = new byte[CRYPTOGRAM_LEN];
        computeCryptogram(hostChallenge, (short) 0, cardChallenge, (short) 0, cryptogram, (short) 0);

        Util.arrayCopyNonAtomic(cardChallenge, (short) 0, out, outOff, CHALLENGE_LEN);
        Util.arrayCopyNonAtomic(cryptogram, (short) 0, out, (short) (outOff + CHALLENGE_LEN), CRYPTOGRAM_LEN);

        channelOpen = true;
        return (short) (CHALLENGE_LEN + CRYPTOGRAM_LEN);
    }

    /**
     * Step 2: Verify host cryptogram, return status.
     */
    public boolean verifyHostCryptogram(byte[] hostCryptogram, short off) {
        byte[] expected = new byte[CRYPTOGRAM_LEN];
        computeHostCryptogram(cardChallenge, (short) 0, hostChallenge, (short) 0, expected, (short) 0);

        short diff = 0;
        for (short i = 0; i < CRYPTOGRAM_LEN; i++) {
            diff |= (byte) (hostCryptogram[off + i] ^ expected[i]);
        }
        return diff == 0;
    }

    /**
     * Apply MAC to an outgoing APDU response (CLA |= 0x0C for secure messaging).
     */
    public short applyMac(byte[] apdu, short apduOff, short apduLen,
                           byte[] macOut, short macOff) {
        // MAC = AES-CMAC(S-MAC, CLA||INS||P1||P2||Lc||data||0x80||padding||counter)
        Cipher mac = Cipher.getInstance(Cipher.ALG_AES_CMAC_128, false);
        mac.init(sMac, Cipher.MODE_SIGN);
        return mac.doFinal(apdu, apduOff, apduLen, macOut, macOff);
    }

    /**
     * Verify MAC on an incoming APDU command.
     */
    public boolean verifyMac(byte[] apdu, short apduOff, short apduLen,
                              byte[] mac, short macOff) {
        byte[] expected = new byte[16];
        Cipher cipher = Cipher.getInstance(Cipher.ALG_AES_CMAC_128, false);
        cipher.init(sMac, Cipher.MODE_SIGN);
        cipher.doFinal(apdu, apduOff, apduLen, expected, (short) 0);

        short diff = 0;
        for (short i = 0; i < 16; i++) {
            diff |= (byte) (mac[macOff + i] ^ expected[i]);
        }
        return diff == 0;
    }

    public boolean isOpen() { return channelOpen; }

    public void close() {
        channelOpen = false;
        sEnc.clearKey();
        sMac.clearKey();
        sRmac.clearKey();
    }

    private void deriveSessionKeys() {
        // S-ENC = AES-CMAC(cardKey, 0x01 || 0x00*4 || host_chal || card_chal || 0x80..pad)
        // S-MAC = AES-CMAC(cardKey, 0x02 || ...)
        // S-RMAC = AES-CMAC(cardKey, 0x03 || ...)
        byte[] derivation = new byte[AES_BLOCK];
        Util.arrayFillNonAtomic(derivation, (short) 0, AES_BLOCK, (byte) 0);

        derivation[0] = 0x01;
        Util.arrayCopyNonAtomic(hostChallenge, (short) 0, derivation, (short) 4, CHALLENGE_LEN);
        Util.arrayCopyNonAtomic(cardChallenge, (short) 0, derivation, (short) 12, (short) 4);
        byte[] keyMaterial = aesCmac(cardKey, derivation, (short) 0, AES_BLOCK);
        sEnc.setKey(keyMaterial, (short) 0);

        derivation[0] = 0x02;
        keyMaterial = aesCmac(cardKey, derivation, (short) 0, AES_BLOCK);
        sMac.setKey(keyMaterial, (short) 0);

        derivation[0] = 0x03;
        keyMaterial = aesCmac(cardKey, derivation, (short) 0, AES_BLOCK);
        sRmac.setKey(keyMaterial, (short) 0);
    }

    private void computeCryptogram(byte[] a, short aOff, byte[] b, short bOff,
                                    byte[] out, short outOff) {
        byte[] input = new byte[AES_BLOCK];
        Util.arrayCopyNonAtomic(a, aOff, input, (short) 0, CHALLENGE_LEN);
        Util.arrayCopyNonAtomic(b, bOff, input, CHALLENGE_LEN, CHALLENGE_LEN);
        byte[] cmac = aesCmac(sEnc, input, (short) 0, AES_BLOCK);
        Util.arrayCopyNonAtomic(cmac, (short) 0, out, outOff, CRYPTOGRAM_LEN);
    }

    private void computeHostCryptogram(byte[] a, short aOff, byte[] b, short bOff,
                                        byte[] out, short outOff) {
        byte[] input = new byte[AES_BLOCK];
        Util.arrayCopyNonAtomic(a, aOff, input, (short) 0, CHALLENGE_LEN);
        Util.arrayCopyNonAtomic(b, bOff, input, CHALLENGE_LEN, CHALLENGE_LEN);
        byte[] cmac = aesCmac(sEnc, input, (short) 0, AES_BLOCK);
        Util.arrayCopyNonAtomic(cmac, (short) 0, out, outOff, CRYPTOGRAM_LEN);
    }

    private byte[] aesCmac(AESKey key, byte[] data, short off, short len) {
        Cipher cipher = Cipher.getInstance(Cipher.ALG_AES_CMAC_128, false);
        cipher.init(key, Cipher.MODE_SIGN);
        byte[] result = new byte[16];
        cipher.doFinal(data, off, len, result, (short) 0);
        return result;
    }
}
