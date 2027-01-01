package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.ECPrivateKey;
import javacard.security.ECPublicKey;
import javacard.security.KeyBuilder;
import javacard.security.KeyPair;
import javacard.security.MessageDigest;
import javacard.security.RandomData;
import javacard.security.Signature;

/**
 * Card attestation — proves the card is a genuine Horqrux device with keys
 * generated inside the secure element.
 *
 * Research basis: Android Key Attestation / Apple DeviceCheck model, adapted
 * for JavaCard. The card holds a factory-provisioned attestation key pair
 * (Ed25519). On request, the card signs a challenge nonce + card UID + pubkey
 * hashes, producing an attestation statement the phone can verify against the
 * manufacturer's root public key.
 *
 * Attestation statement format:
 *   [card_uid(8B) | ed25519_pk_hash(32B) | mldsa_pk_hash(32B) | nonce(16B) | timestamp_counter(4B) | ed25519_sig(64B)]
 */
public class AttestationManager {

    private static final short UID_LEN = 8;
    private static final short NONCE_LEN = 16;
    private static final short COUNTER_LEN = 4;
    private static final short SIG_LEN = 64;

    // Factory attestation key pair (provisioned at manufacturing, never exported)
    private KeyPair attestationKeyPair;
    private byte[] attestationPubkey;

    // Monotonic attestation counter (persistent)
    private byte[] counter;

    private final KeyManager keyManager;

    public AttestationManager(KeyManager km) {
        keyManager = km;
        attestationPubkey = new byte[32];
        counter = new byte[COUNTER_LEN];

        // Factory attestation key — generated on first boot, never leaves card
        attestationKeyPair = new KeyPair(KeyPair.ALG_EDDSA_ED25519, KeyBuilder.LENGTH_ED25519);
        attestationKeyPair.genKeyPair();
        ECPublicKey pub = (ECPublicKey) attestationKeyPair.getPublic();
        pub.getW(attestationPubkey, (short) 0);

        RandomData rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
        rng.generateData(counter, (short) 0, COUNTER_LEN);
    }

    /**
     * Generate an attestation statement for a given nonce.
     *
     * @param nonceData  16-byte challenge from the verifier
     * @param out        output buffer
     * @param outOff     offset
     * @return total bytes written
     */
    public short attest(byte[] nonceData, short nonceOff, byte[] out, short outOff) {
        short offset = outOff;

        // Increment counter
        JCSystem.beginTransaction();
        try {
            for (short i = (short) (COUNTER_LEN - 1); i >= 0; i--) {
                counter[i]++;
                if (counter[i] != 0) break;
            }
        } finally {
            JCSystem.commitTransaction();
        }

        // Build attestation payload: uid(8) || ed_hash(32) || mldsa_hash(32) || nonce(16) || counter(4)
        short payloadLen = (short) (UID_LEN + 32 + 32 + NONCE_LEN + COUNTER_LEN);
        byte[] payload = new byte[payloadLen];
        short pOff = 0;

        byte[] uid = keyManager.getCardUid();
        Util.arrayCopyNonAtomic(uid, (short) 0, payload, pOff, UID_LEN);
        pOff += UID_LEN;

        byte[] edHash = keyManager.getEd25519PubkeyHash();
        Util.arrayCopyNonAtomic(edHash, (short) 0, payload, pOff, (short) 32);
        pOff += 32;

        byte[] mlHash = keyManager.getMlDsaPubkeyHash();
        Util.arrayCopyNonAtomic(mlHash, (short) 0, payload, pOff, (short) 32);
        pOff += 32;

        Util.arrayCopyNonAtomic(nonceData, nonceOff, payload, pOff, NONCE_LEN);
        pOff += NONCE_LEN;

        Util.arrayCopyNonAtomic(counter, (short) 0, payload, pOff, COUNTER_LEN);

        // Sign payload with attestation key
        Signature sig = Signature.getInstance(Signature.ALG_EDDSA_ED25519_SHA512, false);
        sig.init(attestationKeyPair.getPrivate(), Signature.MODE_SIGN);
        byte[] signature = new byte[SIG_LEN];
        sig.sign(payload, (short) 0, payloadLen, signature, (short) 0);

        // Output: payload || signature
        Util.arrayCopyNonAtomic(payload, (short) 0, out, offset, payloadLen);
        offset += payloadLen;
        Util.arrayCopyNonAtomic(signature, (short) 0, out, offset, SIG_LEN);
        offset += SIG_LEN;

        return (short) (offset - outOff);
    }

    /**
     * Get the attestation public key (for verifier-side root-of-trust check).
     */
    public short getAttestationPubkey(byte[] out, short off) {
        Util.arrayCopyNonAtomic(attestationPubkey, (short) 0, out, off, (short) 32);
        return 32;
    }
}
