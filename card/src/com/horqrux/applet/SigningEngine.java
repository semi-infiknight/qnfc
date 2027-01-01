package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.ECPrivateKey;
import javacard.security.KeyPair;
import javacard.security.MessageDigest;
import javacard.security.RandomData;
import javacard.security.Signature;

/**
 * Hybrid signing engine: produces both Ed25519 and ML-DSA-44 signatures
 * for Solana transactions.
 *
 * Ed25519 signs the raw message bytes (Solana v0 transaction message).
 * ML-DSA-44 signs the SHA-512 hash of the message (domain-separated).
 *
 * Both signatures are computed inside the secure element. The private keys
 * never leave the card.
 */
public class SigningEngine {

    private static final short ED25519_SIG_LEN = 64;
    private static final short MLDSA44_SIG_LEN = 2420;
    private static final short SHA512_LEN = 64;

    private final KeyManager keyManager;

    // Scratch buffers (transient, cleared after each signing session)
    private byte[] messageBuffer;
    private short messageLength;
    private byte[] sha512Hash;

    public SigningEngine(KeyManager km) {
        keyManager = km;
        messageBuffer = JCSystem.makeTransientByteArray((short) 1664, JCSystem.CLEAR_ON_DESELECT);
        sha512Hash = JCSystem.makeTransientByteArray(SHA512_LEN, JCSystem.CLEAR_ON_RESET);
        messageLength = 0;
    }

    /**
     * Begin a new signing session. Resets the message buffer.
     */
    public void beginSession() {
        messageLength = 0;
        Util.arrayFillNonAtomic(messageBuffer, (short) 0, (short) messageBuffer.length, (byte) 0);
    }

    /**
     * Append a chunk of the transaction message to the session buffer.
     * Returns false if the buffer would overflow.
     */
    public boolean appendChunk(byte[] data, short offset, short length) {
        if ((short) (messageLength + length) > (short) messageBuffer.length) {
            return false;
        }
        Util.arrayCopyNonAtomic(data, offset, messageBuffer, messageLength, length);
        messageLength += length;
        return true;
    }

    public short getMessageLength() {
        return messageLength;
    }

    /**
     * Finalize signing: compute both Ed25519 and ML-DSA-44 signatures.
     *
     * @param ed25519SigOut  buffer to receive 64-byte Ed25519 signature
     * @param edOffset       offset in ed25519SigOut
     * @param mlDsaSigOut    buffer to receive 2420-byte ML-DSA signature
     * @param mlOffset       offset in mlDsaSigOut
     * @return total bytes written
     */
    public short finalizeSigning(byte[] ed25519SigOut, short edOffset,
                                  byte[] mlDsaSigOut, short mlOffset) {
        if (!keyManager.areKeysGenerated()) {
            return 0;
        }

        // Compute SHA-512 hash of the message for ML-DSA domain separation
        MessageDigest sha512 = MessageDigest.getInstance(MessageDigest.ALG_SHA_512, false);
        sha512.doFinal(messageBuffer, (short) 0, messageLength, sha512Hash, (short) 0);

        // Sign with Ed25519 (signs raw message per RFC 8032 / Solana convention)
        short edLen = signEd25519(messageBuffer, (short) 0, messageLength,
                                   ed25519SigOut, edOffset);

        // Sign with ML-DSA-44 (signs the SHA-512 hash, domain-separated)
        short mlLen = signMlDsa44(sha512Hash, (short) 0, SHA512_LEN,
                                   mlDsaSigOut, mlOffset);

        // Clear sensitive data
        Util.arrayFillNonAtomic(messageBuffer, (short) 0, messageLength, (byte) 0);
        Util.arrayFillNonAtomic(sha512Hash, (short) 0, SHA512_LEN, (byte) 0);
        messageLength = 0;

        return (short) (edLen + mlLen);
    }

    private short signEd25519(byte[] msg, short msgOff, short msgLen,
                               byte[] sigOut, short sigOff) {
        KeyPair kp = keyManager.getEd25519KeyPair();
        Signature ed25519 = Signature.getInstance(Signature.ALG_EDDSA_ED25519_SHA512, false);
        ed25519.init(kp.getPrivate(), Signature.MODE_SIGN);
        return ed25519.sign(msg, msgOff, msgLen, sigOut, sigOff);
    }

    private short signMlDsa44(byte[] hash, short hashOff, short hashLen,
                               byte[] sigOut, short sigOff) {
        KeyPair kp = keyManager.getMlDsaKeyPair();
        // JavaCard 3.2+ PQC API: ALG_ML_DSA_44
        Signature mlDsa = Signature.getInstance(Signature.ALG_ML_DSA_44, false);
        mlDsa.init(kp.getPrivate(), Signature.MODE_SIGN);

        // ML-DSA signs the message with internal hashing; we pass the domain-separated hash
        // Using sign() for one-shot signing (Signature.OneShot on JCDK 3.2+)
        return mlDsa.sign(hash, hashOff, hashLen, sigOut, sigOff);
    }

    /**
     * Abort the current signing session and clear buffers.
     */
    public void abortSession() {
        Util.arrayFillNonAtomic(messageBuffer, (short) 0, (short) messageBuffer.length, (byte) 0);
        Util.arrayFillNonAtomic(sha512Hash, (short) 0, SHA512_LEN, (byte) 0);
        messageLength = 0;
    }
}
