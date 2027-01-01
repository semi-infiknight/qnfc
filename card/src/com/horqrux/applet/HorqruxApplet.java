package com.horqrux.applet;

import javacard.framework.APDU;
import javacard.framework.Applet;
import javacard.framework.ISO7816;
import javacard.framework.ISOException;
import javacard.framework.JCSystem;
import javacard.framework.Util;

/**
 * Horqrux Main Applet — Solana-first post-quantum NFC smart card.
 *
 * Handles APDU dispatch for key generation, hybrid Ed25519 + ML-DSA-44
 * signing of Solana transactions, PIN management, and attestation.
 *
 * AID: A0 00 00 03 08 48 52 43 58 01
 */
public class HorqruxApplet extends Applet {

    // AID
    private static final byte[] HORQRUX_AID = {
        (byte) 0xA0, 0x00, 0x00, 0x03, 0x08,
        0x48, 0x52, 0x43, 0x58, 0x01
    };

    // CLA bytes
    private static final byte CLA_ISO = 0x00;
    private static final byte CLA_PROPRIETARY = (byte) 0x80;

    // INS codes
    private static final byte INS_GET_INFO       = (byte) 0x10;
    private static final byte INS_GENERATE_KEYS  = (byte) 0x20;
    private static final byte INS_IMPORT_SEED    = (byte) 0x22;
    private static final byte INS_GET_PUBKEY     = (byte) 0x30;
    private static final byte INS_SIGN_TX_BEGIN  = (byte) 0x40;
    private static final byte INS_SIGN_TX_CHUNK  = (byte) 0x41;
    private static final byte INS_SIGN_TX_FINAL  = (byte) 0x42;
    private static final byte INS_VERIFY_PIN     = (byte) 0x50;
    private static final byte INS_CHANGE_PIN     = (byte) 0x51;
    private static final byte INS_RESET          = (byte) 0x60;
    private static final byte INS_GET_ATTESTATION = (byte) 0x70;
    // Research commands (v2)
    private static final byte INS_THRESHOLD_SETUP   = (byte) 0x80;
    private static final byte INS_THRESHOLD_BEGIN   = (byte) 0x81;
    private static final byte INS_THRESHOLD_FINAL   = (byte) 0x82;
    private static final byte INS_CHALLENGE         = (byte) 0x90;
    private static final byte INS_SET_NDEF          = (byte) 0xA0;
    private static final byte INS_SPLITTAP_STAGE1   = (byte) 0xB0;
    private static final byte INS_SPLITTAP_STAGE2   = (byte) 0xB1;
    private static final byte INS_SPLITTAP_STAGE3   = (byte) 0xB2;
    private static final byte INS_FALCON_SIGN       = (byte) 0xC0;
    private static final byte INS_GET_FALCON_PK     = (byte) 0xC1;
    // Backup (Tangem-style multi-card clone)
    private static final byte INS_BACKUP_BEGIN     = (byte) 0xD0;
    private static final byte INS_BACKUP_EXPORT    = (byte) 0xD1;
    private static final byte INS_BACKUP_IMPORT    = (byte) 0xD2;

    // Protocol constants
    private static final short MAX_APDU_DATA = 240;
    private static final short MAX_PIN_TRIES = 5;
    private static final short ED25519_PK_LEN = 32;
    private static final short ED25519_SIG_LEN = 64;
    private static final short MLDSA44_PK_LEN = 1312;
    private static final short MLDSA44_SIG_LEN = 2420;
    private static final short SHA256_LEN = 32;

    // Version
    private static final byte VERSION_MAJOR = 1;
    private static final byte VERSION_MINOR = 0;
    private static final byte VERSION_PATCH = 0;

    // Supported schemes bitmap: bit0=Ed25519, bit1=ML-DSA-44
    private static final short SCHEME_ED25519 = 0x0001;
    private static final short SCHEME_MLDSA44 = 0x0002;
    private static final short SUPPORTED_SCHEMES = (short) (SCHEME_ED25519 | SCHEME_MLDSA44);

    // State
    private final KeyManager keyManager;
    private final PinManager pinManager;
    private final SigningEngine signingEngine;
    private final ApduProtocol protocol;
    private final ThresholdSigner thresholdSigner;
    private final RelayGuard relayGuard;
    private final NdefManager ndefManager;
    private final SplitTapPqc splitTapPqc;
    private final FalconEngine falconEngine;
    private final SecureChannel secureChannel;
    private final AttestationManager attestationManager;
    private final BackupManager backupManager;

    // Challenge buffer for relay guard
    private final byte[] challengeBuf;

    private boolean pinVerified;
    private boolean keysInitialized;

    private HorqruxApplet() {
        keyManager = new KeyManager();
        pinManager = new PinManager(MAX_PIN_TRIES);
        signingEngine = new SigningEngine(keyManager);
        protocol = new ApduProtocol(signingEngine, MAX_APDU_DATA);
        thresholdSigner = new ThresholdSigner();
        relayGuard = new RelayGuard();
        ndefManager = new NdefManager();
        splitTapPqc = new SplitTapPqc(keyManager);
        falconEngine = new FalconEngine(keyManager);
        secureChannel = new SecureChannel();
        attestationManager = new AttestationManager(keyManager);
        backupManager = new BackupManager(keyManager);
        challengeBuf = new byte[20];
        pinVerified = false;
        keysInitialized = false;
        register(HORQRUX_AID, (short) HORQRUX_AID.length);
    }

    public static void install(byte[] bArray, short bOffset, byte bLength) {
        new HorqruxApplet().register(bArray, bOffset, bLength);
    }

    public void process(APDU apdu) {
        byte[] buffer = apdu.getBuffer();

        if (apdu.getProtocol() == APDU.PROTOCOL_T0 && buffer[ISO7816.OFFSET_INS] == ISO7816.INS_SELECT) {
            selectApplet(apdu);
            return;
        }

        byte cla = buffer[ISO7816.OFFSET_CLA];
        byte ins = buffer[ISO7816.OFFSET_INS];

        if (cla != CLA_ISO && cla != CLA_PROPRIETARY) {
            ISOException.throwIt(ISO7816.SW_CLA_NOT_SUPPORTED);
        }

        switch (ins) {
            case INS_GET_INFO:
                getInfo(apdu);
                break;
            case INS_GENERATE_KEYS:
                requirePin(apdu);
                generateKeys(apdu);
                break;
            case INS_IMPORT_SEED:
                requirePin(apdu);
                importSeed(apdu);
                break;
            case INS_GET_PUBKEY:
                getPubkey(apdu);
                break;
            case INS_SIGN_TX_BEGIN:
                requirePin(apdu);
                protocol.signTxBegin(apdu);
                break;
            case INS_SIGN_TX_CHUNK:
                requirePin(apdu);
                protocol.signTxChunk(apdu);
                break;
            case INS_SIGN_TX_FINAL:
                requirePin(apdu);
                protocol.signTxFinalize(apdu);
                break;
            case INS_VERIFY_PIN:
                verifyPin(apdu);
                break;
            case INS_CHANGE_PIN:
                requirePin(apdu);
                changePin(apdu);
                break;
            case INS_RESET:
                requirePin(apdu);
                reset(apdu);
                break;
            case INS_GET_ATTESTATION:
                getAttestation(apdu);
                break;
            case INS_THRESHOLD_SETUP:
                requirePin(apdu);
                thresholdSetup(apdu);
                break;
            case INS_THRESHOLD_BEGIN:
                requirePin(apdu);
                thresholdBegin(apdu);
                break;
            case INS_THRESHOLD_FINAL:
                requirePin(apdu);
                thresholdFinal(apdu);
                break;
            case INS_CHALLENGE:
                getChallenge(apdu);
                break;
            case INS_SET_NDEF:
                requirePin(apdu);
                setNdef(apdu);
                break;
            case INS_SPLITTAP_STAGE1:
                requirePin(apdu);
                splitTapStage1(apdu);
                break;
            case INS_SPLITTAP_STAGE2:
                requirePin(apdu);
                splitTapStage2(apdu);
                break;
            case INS_SPLITTAP_STAGE3:
                splitTapStage3(apdu);
                break;
            case INS_FALCON_SIGN:
                requirePin(apdu);
                falconSign(apdu);
                break;
            case INS_GET_FALCON_PK:
                getFalconPubkey(apdu);
                break;
            case INS_BACKUP_BEGIN:
                requirePin(apdu);
                backupBegin(apdu);
                break;
            case INS_BACKUP_EXPORT:
                requirePin(apdu);
                backupExport(apdu);
                break;
            case INS_BACKUP_IMPORT:
                backupImport(apdu);
                break;
            default:
                ISOException.throwIt(ISO7816.SW_INS_NOT_SUPPORTED);
        }
    }

    private void selectApplet(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();
        short aidLen = buffer[ISO7816.OFFSET_LC];
        if (!Util.arrayCompare(buffer, ISO7816.OFFSET_CDATA, HORQRUX_AID, (short) 0, aidLen) == false) {
            if (aidLen == (short) HORQRUX_AID.length) {
                // Return FCI
                short fciLen = buildFci(buffer);
                apdu.setOutgoingAndSend((short) 0, fciLen);
                return;
            }
        }
        ISOException.throwIt(ISO7816.SW_FILE_NOT_FOUND);
    }

    private short buildFci(byte[] buffer) {
        short offset = 0;
        buffer[offset++] = (byte) 0x6F;
        buffer[offset++] = (byte) (HORQRUX_AID.length + 2);
        buffer[offset++] = (byte) 0x84;
        buffer[offset++] = (byte) HORQRUX_AID.length;
        Util.arrayCopyNonAtomic(HORQRUX_AID, (short) 0, buffer, offset, (short) HORQRUX_AID.length);
        offset += HORQRUX_AID.length;
        return offset;
    }

    private void requirePin(APDU apdu) {
        if (!pinVerified && !pinManager.isBlocked()) {
            ISOException.throwIt(ISO7816.SW_SECURITY_STATUS_NOT_SATISFIED);
        }
        if (pinManager.isBlocked()) {
            ISOException.throwIt(ISO7816.SW_SECURITY_STATUS_NOT_SATISFIED);
        }
    }

    private void getInfo(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short offset = 0;

        buffer[offset++] = VERSION_MAJOR;
        buffer[offset++] = VERSION_MINOR;
        buffer[offset++] = VERSION_PATCH;

        offset = Util.setShort(buffer, offset, SUPPORTED_SCHEMES);

        byte[] uid = keyManager.getCardUid();
        buffer[offset++] = (byte) uid.length;
        Util.arrayCopyNonAtomic(uid, (short) 0, buffer, offset, (short) uid.length);
        offset += uid.length;

        short eepromFree = JCSystem.getAvailableMemory(JCSystem.MEMORY_TYPE_PERSISTENT);
        offset = Util.setShort(buffer, offset, eepromFree);

        short ramFree = JCSystem.getAvailableMemory(JCSystem.MEMORY_TYPE_TRANSIENT_RESET);
        offset = Util.setShort(buffer, offset, ramFree);

        buffer[offset++] = (byte) (pinVerified ? 0x01 : 0x00);
        buffer[offset++] = (byte) (keyManager.areKeysGenerated() ? 0x01 : 0x00);

        apdu.setOutgoingAndSend((short) 0, offset);
    }

    private void generateKeys(APDU apdu) {
        if (keyManager.areKeysGenerated()) {
            byte[] buffer = apdu.getBuffer();
            buffer[0] = 0x01;
            apdu.setOutgoingAndSend((short) 0, (short) 1);
            return;
        }

        keyManager.generateAllKeys();
        keysInitialized = true;

        byte[] buffer = apdu.getBuffer();
        short offset = 0;
        buffer[offset++] = 0x00;

        byte[] edHash = keyManager.getEd25519PubkeyHash();
        Util.arrayCopyNonAtomic(edHash, (short) 0, buffer, offset, SHA256_LEN);
        offset += SHA256_LEN;

        byte[] mldsaHash = keyManager.getMlDsaPubkeyHash();
        Util.arrayCopyNonAtomic(mldsaHash, (short) 0, buffer, offset, SHA256_LEN);
        offset += SHA256_LEN;

        apdu.setOutgoingAndSend((short) 0, offset);
    }

    private void importSeed(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();
        keyManager.importFromSeed(buffer, ISO7816.OFFSET_CDATA, recvLen);
        keysInitialized = true;
        buffer[0] = 0x00;
        apdu.setOutgoingAndSend((short) 0, (short) 1);
    }

    private void getPubkey(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        byte p1 = buffer[ISO7816.OFFSET_P1];
        byte p2 = buffer[ISO7816.OFFSET_P2];

        if (!keyManager.areKeysGenerated()) {
            ISOException.throwIt(ISO7816.SW_COMMAND_NOT_ALLOWED);
        }

        if (p1 == 0x01) {
            byte[] pk = keyManager.getEd25519Pubkey();
            Util.arrayCopyNonAtomic(pk, (short) 0, buffer, (short) 0, ED25519_PK_LEN);
            apdu.setOutgoingAndSend((short) 0, ED25519_PK_LEN);
        } else if (p1 == 0x02) {
            byte[] pk = keyManager.getMlDsaPubkey();
            short chunkSize = MAX_APDU_DATA;
            short start = (short) (p2 * chunkSize);
            short remaining = (short) (MLDSA44_PK_LEN - start);
            short len = (remaining < chunkSize) ? remaining : chunkSize;
            if (start >= MLDSA44_PK_LEN) {
                ISOException.throwIt(ISO7816.SW_WRONG_P1P2);
            }
            Util.arrayCopyNonAtomic(pk, start, buffer, (short) 0, len);
            apdu.setOutgoingAndSend((short) 0, len);
        } else {
            ISOException.throwIt(ISO7816.SW_WRONG_P1P2);
        }
    }

    private void verifyPin(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();

        if (pinManager.isBlocked()) {
            buffer[0] = 0x00;
            apdu.setOutgoingAndSend((short) 0, (short) 1);
            ISOException.throwIt((short) (0x63C0));
        }

        boolean ok = pinManager.verifyPin(buffer, ISO7816.OFFSET_CDATA, recvLen);
        if (ok) {
            pinVerified = true;
            buffer[0] = pinManager.getRemainingTries();
            apdu.setOutgoingAndSend((short) 0, (short) 1);
        } else {
            short remaining = pinManager.getRemainingTries();
            ISOException.throwIt((short) (0x63C0 | remaining));
        }
    }

    private void changePin(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();
        pinManager.changePin(buffer, ISO7816.OFFSET_CDATA, recvLen);
        buffer[0] = 0x00;
        apdu.setOutgoingAndSend((short) 0, (short) 1);
    }

    private void reset(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();
        keyManager.wipeAllKeys();
        pinManager.reset();
        pinVerified = false;
        keysInitialized = false;
        buffer[0] = 0x00;
        apdu.setOutgoingAndSend((short) 0, (short) 1);
    }

    private void getAttestation(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();
        short len = attestationManager.attest(buffer, ISO7816.OFFSET_CDATA, buffer, (short) 0);
        apdu.setOutgoingAndSend((short) 0, len);
    }

    private void thresholdSetup(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();
        thresholdSigner.setup(buffer, ISO7816.OFFSET_CDATA, recvLen);
        byte[] cardPub = thresholdSigner.getCardPubShare();
        Util.arrayCopyNonAtomic(cardPub, (short) 0, buffer, (short) 0, (short) 32);
        byte[] combined = new byte[32];
        thresholdSigner.getCombinedPubkey(combined, (short) 0);
        Util.arrayCopyNonAtomic(combined, (short) 0, buffer, (short) 32, (short) 32);
        apdu.setOutgoingAndSend((short) 0, (short) 64);
    }

    private void thresholdBegin(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();
        short len = thresholdSigner.beginSigning(buffer, ISO7816.OFFSET_CDATA, recvLen,
                                                    buffer, (short) 0);
        apdu.setOutgoingAndSend((short) 0, len);
    }

    private void thresholdFinal(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();
        short len = thresholdSigner.finalizeSigning(buffer, ISO7816.OFFSET_CDATA,
                                                      buffer, (short) 0);
        apdu.setOutgoingAndSend((short) 0, len);
    }

    private void getChallenge(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short len = relayGuard.generateChallenge(challengeBuf, (short) 0);
        Util.arrayCopyNonAtomic(challengeBuf, (short) 0, buffer, (short) 0, len);
        apdu.setOutgoingAndSend((short) 0, len);
    }

    private void setNdef(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();
        ndefManager.setSolanaPayUrl(buffer, ISO7816.OFFSET_CDATA, recvLen);
        buffer[0] = 0x00;
        apdu.setOutgoingAndSend((short) 0, (short) 1);
    }

    private void splitTapStage1(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();
        // Data: [rnd(32B) || message]
        byte[] rnd = new byte[32];
        Util.arrayCopyNonAtomic(buffer, ISO7816.OFFSET_CDATA, rnd, (short) 0, (short) 32);
        short msgLen = (short) (recvLen - 32);
        byte status = splitTapPqc.stage1Begin(buffer, (short) (ISO7816.OFFSET_CDATA + 32), msgLen,
                                               rnd, (short) 0);
        buffer[0] = status;
        apdu.setOutgoingAndSend((short) 0, (short) 1);
    }

    private void splitTapStage2(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        byte[] zOut = new byte[2420];
        byte status = splitTapPqc.stage2ChallengeResponse(zOut, (short) 0);
        buffer[0] = status;
        apdu.setOutgoingAndSend((short) 0, (short) 1);
    }

    private void splitTapStage3(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        byte[] sig = new byte[2420];
        short len = splitTapPqc.stage3Finalize(sig, (short) 0);
        if (len > 0 && len <= buffer.length) {
            Util.arrayCopyNonAtomic(sig, (short) 0, buffer, (short) 0, len);
            apdu.setOutgoingAndSend((short) 0, len);
        } else {
            ISOException.throwIt(ISO7816.SW_WRONG_LENGTH);
        }
    }

    private void falconSign(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();
        byte[] sig = new byte[666];
        short len = falconEngine.sign(buffer, ISO7816.OFFSET_CDATA, recvLen, sig, (short) 0);
        if (len > 0) {
            Util.arrayCopyNonAtomic(sig, (short) 0, buffer, (short) 0, len);
            apdu.setOutgoingAndSend((short) 0, len);
        } else {
            ISOException.throwIt(ISO7816.SW_COMMAND_NOT_ALLOWED);
        }
    }

    private void getFalconPubkey(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        byte chunkIdx = buffer[ISO7816.OFFSET_P2];
        short len = falconEngine.getPubkey(buffer, (short) 0, chunkIdx);
        apdu.setOutgoingAndSend((short) 0, len);
    }

    private void backupBegin(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();
        // data: passphrase || dest_card_uid(8B)
        short passLen = (short) (recvLen - 8);
        short nonceLen = backupManager.beginExport(buffer, ISO7816.OFFSET_CDATA, passLen,
            buffer, (short) (ISO7816.OFFSET_CDATA + passLen), buffer, (short) 0);
        apdu.setOutgoingAndSend((short) 0, nonceLen);
    }

    private void backupExport(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        byte[] blob = new byte[4096];
        short len = backupManager.exportBlob(blob, (short) 0);
        // Send in chunks via APDU response chaining
        if (len <= buffer.length) {
            Util.arrayCopyNonAtomic(blob, (short) 0, buffer, (short) 0, len);
            apdu.setOutgoingAndSend((short) 0, len);
        } else {
            ISOException.throwIt(ISO7816.SW_WRONG_LENGTH);
        }
    }

    private void backupImport(APDU apdu) {
        byte[] buffer = apdu.getBuffer();
        short recvLen = apdu.setIncomingAndReceive();
        // data: blob || passphrase || source_card_uid(8B)
        // Last 8 bytes = source uid; preceding bytes before passphrase = blob
        // Simplified: blob_len prefix(2B) || blob || passphrase || source_uid(8B)
        short blobLen = (short) ((buffer[ISO7816.OFFSET_CDATA] << 8) | buffer[ISO7816.OFFSET_CDATA + 1]);
        short blobOff = (short) (ISO7816.OFFSET_CDATA + 2);
        short passOff = (short) (blobOff + blobLen);
        short passLen = (short) (recvLen - 2 - blobLen - 8);
        short uidOff = (short) (passOff + passLen);
        boolean ok = backupManager.importBlob(buffer, blobOff, blobLen,
            buffer, passOff, passLen, buffer, uidOff);
        buffer[0] = (byte) (ok ? 0x00 : 0xFF);
        apdu.setOutgoingAndSend((short) 0, (short) 1);
    }

    public void onDeselect() {
        pinVerified = false;
        protocol.abortSession();
        thresholdSigner.reset();
        splitTapPqc.abort();
    }
}
