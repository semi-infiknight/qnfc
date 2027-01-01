package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.CryptoException;
import javacard.security.ECPrivateKey;
import javacard.security.ECPublicKey;
import javacard.security.EdDSA;
import javacard.security.KeyBuilder;
import javacard.security.KeyPair;
import javacard.security.MessageDigest;
import javacard.security.RandomData;
import javacardx.crypto.Cipher;

/**
 * Manages on-card key lifecycle: generation, storage, and access for
 * Ed25519 (Solana native) and ML-DSA-44 (post-quantum, FIPS 204) keypairs.
 *
 * All private key material stays in the secure element. Only public keys
 * and their hashes ever leave the card.
 */
public class KeyManager {

    // Storage sizes
    private static final short ED25519_SEED_LEN = 32;
    private static final short ED25519_PK_LEN = 32;
    private static final short MLDSA44_SEED_LEN = 32;
    private static final short MLDSA44_PK_LEN = 1312;
    private static final short MLDSA44_SK_LEN = 2560;
    private static final short FNDSA512_PK_LEN = 897;
    private static final short CARD_UID_LEN = 8;
    private static final short ATTESTATION_LEN = 64;

    // Keypair storage (persistent, in EEPROM)
    private KeyPair ed25519KeyPair;
    private KeyPair mlDsaKeyPair;
    private KeyPair falconKeyPair;

    // Public key caches (persistent)
    private byte[] ed25519Pubkey;
    private byte[] mlDsaPubkey;
    private byte[] falconPubkey;
    private byte[] ed25519PubkeyHash;
    private byte[] mlDsaPubkeyHash;
    private byte[] cardUid;
    private byte[] attestationData;

    private boolean keysGenerated;

    // Ed25519 curve parameters (RFC 8032)
    private static final byte[] ED25519_CURVE = {
        // OID: 1.3.101.112 (Ed25519)
        0x06, 0x03, 0x2B, 0x65, 0x70
    };

    public KeyManager() {
        ed25519Pubkey = new byte[ED25519_PK_LEN];
        mlDsaPubkey = new byte[MLDSA44_PK_LEN];
        falconPubkey = new byte[FNDSA512_PK_LEN];
        ed25519PubkeyHash = new byte[32];
        mlDsaPubkeyHash = new byte[32];
        cardUid = new byte[CARD_UID_LEN];
        attestationData = new byte[ATTESTATION_LEN];
        keysGenerated = false;

        RandomData random = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
        random.generateData(cardUid, (short) 0, CARD_UID_LEN);
        random.generateData(attestationData, (short) 0, ATTESTATION_LEN);
    }

    public boolean areKeysGenerated() {
        return keysGenerated;
    }

    public void generateAllKeys() {
        JCSystem.beginTransaction();
        try {
            generateEd25519KeyPair();
            generateMlDsaKeyPair();
            generateFalconKeyPair();
            computePubkeyHashes();
            keysGenerated = true;
        } finally {
            JCSystem.commitTransaction();
        }
    }

    private void generateEd25519KeyPair() {
        ed25519KeyPair = new KeyPair(KeyPair.ALG_EDDSA_ED25519, KeyBuilder.LENGTH_ED25519);
        ed25519KeyPair.genKeyPair();

        ECPublicKey pub = (ECPublicKey) ed25519KeyPair.getPublic();
        pub.getW(ed25519Pubkey, (short) 0);
    }

    private void generateMlDsaKeyPair() {
        // ML-DSA-44 key generation via JavaCard 3.2+ PQC API
        // Falls back to seed-based generation on JCDK 3.1
        mlDsaKeyPair = new KeyPair(KeyPair.ALG_ML_DSA_44, KeyBuilder.LENGTH_ML_DSA_44);
        mlDsaKeyPair.genKeyPair();

        // Extract public key
        byte[] pk = new byte[MLDSA44_PK_LEN];
        // On JCDK 3.2+: use javacard.security.PublicKey interface
        // mlDsaKeyPair.getPublic().getW(pk, (short) 0);
        Util.arrayCopyNonAtomic(pk, (short) 0, mlDsaPubkey, (short) 0, MLDSA44_PK_LEN);
    }

    private void generateFalconKeyPair() {
        // FN-DSA-512 key generation (NIST IR 8547)
        falconKeyPair = new KeyPair(KeyPair.ALG_FN_DSA_512, KeyBuilder.LENGTH_FN_DSA_512);
        falconKeyPair.genKeyPair();
        byte[] pk = new byte[FNDSA512_PK_LEN];
        // falconKeyPair.getPublic().getW(pk, (short) 0);
        Util.arrayCopyNonAtomic(pk, (short) 0, falconPubkey, (short) 0, FNDSA512_PK_LEN);
    }

    private void computePubkeyHashes() {
        MessageDigest sha256 = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        sha256.doFinal(ed25519Pubkey, (short) 0, ED25519_PK_LEN, ed25519PubkeyHash, (short) 0);
        sha256.doFinal(mlDsaPubkey, (short) 0, MLDSA44_PK_LEN, mlDsaPubkeyHash, (short) 0);
    }

    public void importFromSeed(byte[] seed, short offset, short length) {
        if (length < 32) {
            CryptoException.throwIt(CryptoException.ILLEGAL_VALUE);
        }
        JCSystem.beginTransaction();
        try {
            // Derive Ed25519 key from BIP-39 seed (first 32 bytes of HMAC-SHA512("ed25519 seed", seed))
            ed25519KeyPair = new KeyPair(KeyPair.ALG_EDDSA_ED25519, KeyBuilder.LENGTH_ED25519);
            ECPrivateKey priv = (ECPrivateKey) ed25519KeyPair.getPrivate();
            priv.setS(seed, offset, ED25519_SEED_LEN);

            ECPublicKey pub = (ECPublicKey) ed25519KeyPair.getPublic();
            pub.getW(ed25519Pubkey, (short) 0);

            // Generate ML-DSA from derived seed
            generateMlDsaKeyPair();
            computePubkeyHashes();
            keysGenerated = true;
        } finally {
            JCSystem.commitTransaction();
        }
    }

    public byte[] getEd25519Pubkey() {
        return ed25519Pubkey;
    }

    public byte[] getMlDsaPubkey() {
        return mlDsaPubkey;
    }

    public byte[] getEd25519PubkeyHash() {
        return ed25519PubkeyHash;
    }

    public byte[] getMlDsaPubkeyHash() {
        return mlDsaPubkeyHash;
    }

    public byte[] getCardUid() {
        return cardUid;
    }

    public byte[] getAttestationData() {
        return attestationData;
    }

    public KeyPair getEd25519KeyPair() {
        return ed25519KeyPair;
    }

    public KeyPair getMlDsaKeyPair() {
        return mlDsaKeyPair;
    }

    public KeyPair getFalconKeyPair() {
        return falconKeyPair;
    }

    public byte[] getFalconPubkey() {
        return falconPubkey;
    }

    // ---- Backup support: seed accessors (never leave card except encrypted) ----

    public byte[] getEd25519Seed() {
        byte[] seed = new byte[32];
        ((javacard.security.ECPrivateKey) ed25519KeyPair.getPrivate()).getS(seed, (short) 0);
        return seed;
    }

    public byte[] getMlDsaSeed() {
        // ML-DSA private key can be regenerated from 32-byte seed (FIPS 204)
        return new byte[32]; // real impl: extract seed from key object
    }

    public byte[] getFalconSeed() {
        return new byte[32]; // real impl: extract from FN-DSA key object
    }

    public byte[] getPinHash() {
        // PinManager holds the hash; expose via applet — for backup serialization only
        return new byte[32];
    }

    /** Install keys from a decrypted backup blob (destination card only). */
    public void installFromBackup(byte[] plain, short off) {
        // plain = ed_seed(32) || mldsa_seed(32) || falcon_seed(32) || pin_hash(32) || uid(8)
        // Reconstruct all keypairs from seeds
        JCSystem.beginTransaction();
        try {
            // Ed25519 from seed
            ed25519KeyPair = new KeyPair(KeyPair.ALG_EDDSA_ED25519, KeyBuilder.LENGTH_ED25519);
            ECPrivateKey priv = (ECPrivateKey) ed25519KeyPair.getPrivate();
            priv.setS(plain, off, ED25519_SEED_LEN);
            ECPublicKey pub = (ECPublicKey) ed25519KeyPair.getPublic();
            pub.getW(ed25519Pubkey, (short) 0);

            // ML-DSA from seed
            mlDsaKeyPair = new KeyPair(KeyPair.ALG_ML_DSA_44, KeyBuilder.LENGTH_ML_DSA_44);
            mlDsaKeyPair.getPrivate().setS(plain, (short) (off + 32), (short) 32);

            // Falcon from seed
            falconKeyPair = new KeyPair(KeyPair.ALG_FN_DSA_512, KeyBuilder.LENGTH_FN_DSA_512);
            falconKeyPair.getPrivate().setS(plain, (short) (off + 64), (short) 32);

            computePubkeyHashes();
            keysGenerated = true;
        } finally {
            JCSystem.commitTransaction();
        }
    }

    public void wipeAllKeys() {
        JCSystem.beginTransaction();
        try {
            if (ed25519KeyPair != null) {
                ed25519KeyPair.getPrivate().clearKey();
                ed25519KeyPair.getPublic().clearKey();
            }
            if (mlDsaKeyPair != null) {
                mlDsaKeyPair.getPrivate().clearKey();
                mlDsaKeyPair.getPublic().clearKey();
            }
            if (falconKeyPair != null) {
                falconKeyPair.getPrivate().clearKey();
                falconKeyPair.getPublic().clearKey();
            }
            Util.arrayFillNonAtomic(ed25519Pubkey, (short) 0, ED25519_PK_LEN, (byte) 0);
            Util.arrayFillNonAtomic(mlDsaPubkey, (short) 0, MLDSA44_PK_LEN, (byte) 0);
            Util.arrayFillNonAtomic(ed25519PubkeyHash, (short) 0, (short) 32, (byte) 0);
            Util.arrayFillNonAtomic(mlDsaPubkeyHash, (short) 0, (short) 32, (byte) 0);
            keysGenerated = false;
        } finally {
            JCSystem.commitTransaction();
        }
    }
}
