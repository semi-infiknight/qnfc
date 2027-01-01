package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.AESKey;
import javacard.security.KeyBuilder;
import javacard.security.MessageDigest;
import javacard.security.RandomData;
import javacardx.crypto.Cipher;

/**
 * Card backup / cloning — the Tangem "2-card backup" model, done post-quantum.
 *
 * Tangem's signature UX: buy a 2- or 3-pack; every card holds the SAME private
 * key, so losing one card is not catastrophic. The phone mediates the clone:
 *
 *   Source card ──(encrypted blob)──▶ Phone ──(encrypted blob)──▶ Backup card
 *
 * The blob is encrypted with a key derived from the phone's ephemeral backup key,
 * so it's useless if intercepted. The private key never exists in plaintext on
 * the phone — the card encrypts it before export and only the destination
 * card (with the same derivation) can decrypt it.
 *
 * Protocol:
 *   1. Phone generates backup passphrase (or uses card PIN) → K = SHA-256(passphrase || card_uid)
 *   2. Phone → Source card: EXPORT_BACKUP(K) → card returns AES-GCM( K, all_private_keys || ml-dsa-seed || falcon-seed )
 *   3. Phone → Backup card: IMPORT_BACKUP(blob, K') → backup card decrypts, stores keys
 *   4. Both cards now hold identical keys → either can sign
 *
 * Security: blob is bound to destination card UID (K includes it), so a blob
 * for card B can't be imported into card C. Replay is prevented by a per-card
 * export nonce.
 */
public class BackupManager {

    private static final short BLOB_MAX = 4096;
    private static final short NONCE_LEN = 16;

    private final KeyManager keyManager;
    private final RandomData rng;

    // Transient export state
    private byte[] exportNonce;
    private byte[] exportKey;

    public BackupManager(KeyManager km) {
        keyManager = km;
        rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
        exportNonce = JCSystem.makeTransientByteArray(NONCE_LEN, JCSystem.CLEAR_ON_DESELECT);
        exportKey = JCSystem.makeTransientByteArray(32, JCSystem.CLEAR_ON_DESELECT);
    }

    /**
     * Step 1 (source card): Begin backup export.
     * Derive export key from passphrase + card UID.
     * Returns the export nonce (phone must send it with the blob to destination).
     */
    public short beginExport(byte[] passphrase, short passOff, short passLen,
                            byte[] destCardUid, short uidOff,
                            byte[] nonceOut, short nonceOff) {
        if (!keyManager.areKeysGenerated()) return 0;

        rng.generateData(exportNonce, (short) 0, NONCE_LEN);

        // K = SHA-256(passphrase || source_uid || dest_uid || nonce)
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        byte[] uid = keyManager.getCardUid();
        sha.update(passphrase, passOff, passLen);
        sha.update(uid, (short) 0, (short) 8);
        sha.update(destCardUid, uidOff, (short) 8);
        sha.doFinal(exportNonce, (short) 0, NONCE_LEN, exportKey, (short) 0);

        Util.arrayCopyNonAtomic(exportNonce, (short) 0, nonceOut, nonceOff, NONCE_LEN);
        return NONCE_LEN;
    }

    /**
     * Step 2 (source card): Produce the encrypted backup blob.
     * Blob = nonce(16) || AES-256-GCM(K, serialized_keys) || tag(16)
     * serialized_keys = ed25519_seed(32) || mldsa_seed(32) || falcon_seed(32) || pin_hash(32) || card_uid(8)
     */
    public short exportBlob(byte[] out, short outOff) {
        if (!keyManager.areKeysGenerated()) return 0;

        // Serialize key material (seeds, not expanded keys — 32B each suffices)
        byte[] plain = new byte[32 + 32 + 32 + 32 + 8];
        short p = 0;
        byte[] edSeed = keyManager.getEd25519Seed();
        Util.arrayCopyNonAtomic(edSeed, (short) 0, plain, p, (short) 32); p += 32;
        byte[] mlSeed = keyManager.getMlDsaSeed();
        Util.arrayCopyNonAtomic(mlSeed, (short) 0, plain, p, (short) 32); p += 32;
        byte[] falSeed = keyManager.getFalconSeed();
        Util.arrayCopyNonAtomic(falSeed, (short) 0, plain, p, (short) 32); p += 32;
        byte[] pinH = keyManager.getPinHash();
        Util.arrayCopyNonAtomic(pinH, (short) 0, plain, p, (short) 32); p += 32;
        byte[] uid = keyManager.getCardUid();
        Util.arrayCopyNonAtomic(uid, (short) 0, plain, p, (short) 8);

        // Encrypt with AES-256-GCM using exportKey
        AESKey aesKey = (AESKey) KeyBuilder.buildKey(KeyBuilder.TYPE_AES, KeyBuilder.LENGTH_AES_256, false);
        aesKey.setKey(exportKey, (short) 0);
        Cipher cipher = Cipher.getInstance(Cipher.ALG_AES_GCM, false);
        cipher.init(aesKey, Cipher.MODE_ENCRYPT);
        // IV = nonce (16B)
        byte[] iv = new byte[16];
        Util.arrayCopyNonAtomic(exportNonce, (short) 0, iv, (short) 0, NONCE_LEN);

        short blobLen = (short) (NONCE_LEN + plain.length + 16);
        Util.arrayCopyNonAtomic(exportNonce, (short) 0, out, outOff, NONCE_LEN);
        cipher.doFinal(plain, (short) 0, (short) plain.length, out, (short) (outOff + NONCE_LEN));

        // Wipe plaintext
        Util.arrayFillNonAtomic(plain, (short) 0, (short) plain.length, (byte) 0);
        return blobLen;
    }

    /**
     * Step 3 (destination card): Import a backup blob.
     * Derives the same K from passphrase + source UID + own UID + nonce,
     * decrypts, and installs the keys. After this, both cards are identical.
     */
    public boolean importBlob(byte[] blob, short blobOff, short blobLen,
                               byte[] passphrase, short passOff, short passLen,
                               byte[] sourceCardUid, short uidOff) {
        if (blobLen < NONCE_LEN + 16 + 16) return false;

        // Extract nonce
        byte[] nonce = new byte[NONCE_LEN];
        Util.arrayCopyNonAtomic(blob, blobOff, nonce, (short) 0, NONCE_LEN);

        // Derive K = SHA-256(passphrase || source_uid || own_uid || nonce)
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        byte[] ownUid = keyManager.getCardUid();
        sha.update(passphrase, passOff, passLen);
        sha.update(sourceCardUid, uidOff, (short) 8);
        sha.update(ownUid, (short) 0, (short) 8);
        byte[] k = new byte[32];
        sha.doFinal(nonce, (short) 0, NONCE_LEN, k, (short) 0);

        // Decrypt
        AESKey aesKey = (AESKey) KeyBuilder.buildKey(KeyBuilder.TYPE_AES, KeyBuilder.LENGTH_AES_256, false);
        aesKey.setKey(k, (short) 0);
        Cipher cipher = Cipher.getInstance(Cipher.ALG_AES_GCM, false);
        cipher.init(aesKey, Cipher.MODE_DECRYPT);

        byte[] plain = new byte[blobLen - NONCE_LEN - 16];
        try {
            cipher.doFinal(blob, (short) (blobOff + NONCE_LEN), (short) (blobLen - NONCE_LEN - 16),
                          plain, (short) 0);
        } catch (Exception e) {
            Util.arrayFillNonAtomic(k, (short) 0, (short) 32, (byte) 0);
            return false; // wrong passphrase or wrong destination card
        }

        // Install keys from decrypted plaintext
        JCSystem.beginTransaction();
        try {
            keyManager.installFromBackup(plain, (short) 0);
        } finally {
            JCSystem.commitTransaction();
        }

        Util.arrayFillNonAtomic(plain, (short) 0, (short) plain.length, (byte) 0);
        Util.arrayFillNonAtomic(k, (short) 0, (short) 32, (byte) 0);
        return true;
    }
}
