package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.KeyPair;
import javacard.security.MessageDigest;
import javacard.security.RandomData;
import javacard.security.Signature;

/**
 * FN-DSA-512 (Falcon-512) compact post-quantum signing engine.
 *
 * Research basis:
 *   - SIMD-0461: Falcon-512 (FN-DSA) precompile for Solana signature verification
 *   - NIST IR 8547: FN-DSA is a NIST-selected PQC signature scheme
 *   - Falcon-512: 897-byte public key, 666-byte signature (vs ML-DSA-44: 1312B / 2420B)
 *
 * Falcon produces signatures ~3.6× smaller than ML-DSA-44, making it ideal for
 * NFC transmission (fewer APDU chunks) and Solana transaction size limits.
 * The trade-off: Falcon key generation and signing are more complex (requires
 * floating-point FFT over NTRU lattices), but signing fits in the secure element.
 *
 * On-card FN-DSA-512 signs the SHA-512 hash of the Solana message, producing a
 * 666-byte signature that Solana's Falcon precompile (SIMD-0461) can verify on-chain.
 */
public class FalconEngine {

    public static final short FNDSA512_PK_LEN = 897;
    public static final short FNDSA512_SK_LEN = 1281;
    public static final short FNDSA512_SIG_LEN = 666;
    private static final short SHA512_LEN = 64;

    private final KeyManager keyManager;
    private byte[] sigBuffer;

    public FalconEngine(KeyManager km) {
        keyManager = km;
        sigBuffer = JCSystem.makeTransientByteArray(FNDSA512_SIG_LEN, JCSystem.CLEAR_ON_DESELECT);
    }

    /**
     * Sign a message with FN-DSA-512.
     *
     * @param message   the Solana transaction message bytes
     * @param msgOff    offset
     * @param msgLen    length
     * @param sigOut    output buffer for 666-byte signature
     * @param sigOff    offset in output buffer
     * @return number of bytes written (666), or 0 on error
     */
    public short sign(byte[] message, short msgOff, short msgLen,
                       byte[] sigOut, short sigOff) {
        if (!keyManager.areKeysGenerated()) return 0;

        // Domain-separate: FN-DSA signs H(message) per the Solana precompile convention
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_512, false);
        byte[] hash = new byte[SHA512_LEN];
        sha.doFinal(message, msgOff, msgLen, hash, (short) 0);

        // FN-DSA-512 sign via JavaCard PQC API (JCDK 3.2+ ALG_FN_DSA_512)
        // or via the NIST reference implementation ported to JavaCard
        KeyPair kp = keyManager.getFalconKeyPair();
        Signature fnDsa = Signature.getInstance(Signature.ALG_FN_DSA_512, false);
        fnDsa.init(kp.getPrivate(), Signature.MODE_SIGN);

        short len = fnDsa.sign(hash, (short) 0, SHA512_LEN, sigOut, sigOff);

        Util.arrayFillNonAtomic(hash, (short) 0, SHA512_LEN, (byte) 0);
        return len;
    }

    /**
     * Get the FN-DSA-512 public key (897 bytes), chunked for APDU response.
     */
    public short getPubkey(byte[] out, short off, byte chunkIndex) {
        byte[] pk = keyManager.getFalconPubkey();
        short chunkSize = 240;
        short start = (short) (chunkIndex * chunkSize);
        if (start >= FNDSA512_PK_LEN) return 0;
        short remaining = (short) (FNDSA512_PK_LEN - start);
        short len = (remaining < chunkSize) ? remaining : chunkSize;
        Util.arrayCopyNonAtomic(pk, start, out, off, len);
        return len;
    }
}
