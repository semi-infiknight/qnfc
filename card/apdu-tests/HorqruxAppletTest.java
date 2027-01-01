package com.horqrux.applet.test;

import com.licel.jcardsim.smartcardio.CardSimulator;
import com.licel.jcardsim.utils.AIDUtil;
import javacard.framework.AID;
import javax.smartcardio.CommandAPDU;
import javax.smartcardio.ResponseAPDU;

/**
 * jCardSim tests — runs the Horqrux applet in a simulated JavaCard VM.
 * Validates APDU protocol end-to-end without physical hardware.
 *
 * Run: mvn test  (requires jcardsim dependency)
 */
public class HorqruxAppletTest {

    private static final byte[] HORQRUX_AID_BYTES = {
        (byte) 0xA0, 0x00, 0x00, 0x03, 0x08, 0x48, 0x52, 0x43, 0x58, 0x01
    };

    private CardSimulator simulator;

    public void setUp() throws Exception {
        simulator = new CardSimulator();
        AID aid = AIDUtil.createAID(HORQRUX_AID_BYTES, (short) 0, (byte) HORQRUX_AID_BYTES.length);
        simulator.installApplet(aid, com.horqrux.applet.HorqruxApplet.class);
        simulator.selectApplet(aid);
    }

    private ResponseAPDU send(int cla, int ins, int p1, int p2, byte[] data) throws Exception {
        byte[] cmd = new byte[5 + (data != null ? data.length : 0)];
        cmd[0] = (byte) cla; cmd[1] = (byte) ins; cmd[2] = (byte) p1; cmd[3] = (byte) p2;
        if (data != null) {
            cmd[4] = (byte) data.length;
            System.arraycopy(data, 0, cmd, 5, data.length);
        }
        return simulator.transmitCommand(new CommandAPDU(cmd));
    }

    public void testSelectAndGetInfo() throws Exception {
        setUp();
        ResponseAPDU resp = send(0x80, 0x10, 0x00, 0x00, null);
        assert resp.getSW() == 0x9000 : "GET_INFO should return 9000, got " + Integer.toHexString(resp.getSW());
        byte[] data = resp.getData();
        assert data.length > 10 : "GET_INFO should return info blob";
    }

    public void testVerifyDefaultPin() throws Exception {
        setUp();
        byte[] pin = { 0x30, 0x30, 0x30, 0x30 }; // "0000"
        ResponseAPDU resp = send(0x80, 0x50, 0x00, 0x00, pin);
        assert resp.getSW() == 0x9000 : "Default PIN should verify";
    }

    public void testWrongPinDecrementsCounter() throws Exception {
        setUp();
        byte[] wrong = { 0x31, 0x31, 0x31, 0x31 }; // "1111"
        ResponseAPDU resp = send(0x80, 0x50, 0x00, 0x00, wrong);
        int sw = resp.getSW();
        assert (sw & 0xFFF0) == 0x63C0 : "Wrong PIN should return 63CX";
        assert (sw & 0x0F) == 4 : "Should have 4 tries remaining, got " + (sw & 0x0F);
    }

    public void testGenerateKeysAndGetPubkey() throws Exception {
        setUp();
        send(0x80, 0x50, 0x00, 0x00, new byte[]{0x30,0x30,0x30,0x30}); // PIN
        ResponseAPDU gen = send(0x80, 0x20, 0x00, 0x00, null);
        assert gen.getSW() == 0x9000 : "GENERATE_KEYS failed";

        ResponseAPDU pk = send(0x80, 0x30, 0x01, 0x00, null);
        assert pk.getSW() == 0x9000;
        assert pk.getData().length == 32 : "Ed25519 pubkey should be 32 bytes";
    }

    public void testSignTransactionChunked() throws Exception {
        setUp();
        send(0x80, 0x50, 0x00, 0x00, new byte[]{0x30,0x30,0x30,0x30});
        send(0x80, 0x20, 0x00, 0x00, null); // generate keys

        byte[] msg = new byte[500];
        for (int i = 0; i < msg.length; i++) msg[i] = (byte) 0xAA;

        // BEGIN
        byte[] meta = new byte[8];
        meta[0] = 0; meta[1] = 0; meta[2] = (byte) 0x01; meta[3] = (byte) 0xF4; // 500
        meta[4] = 1; meta[5] = 0; meta[6] = (byte) 0x80; meta[7] = 0;
        ResponseAPDU begin = send(0x80, 0x40, 0x00, 0x00, meta);
        assert begin.getSW() == 0x9000 : "SIGN_BEGIN failed";

        // CHUNK 0 (240B) + CHUNK 1 (240B)
        byte[] c0 = new byte[240]; byte[] c1 = new byte[240];
        System.arraycopy(msg, 0, c0, 0, 240);
        System.arraycopy(msg, 240, c1, 0, 240);
        assert send(0x80, 0x41, 0x00, 0x00, c0).getSW() == 0x9000;
        assert send(0x80, 0x41, 0x01, 0x00, c1).getSW() == 0x9000;

        // FINALIZE (20B remaining + 4B length)
        byte[] last = new byte[20]; System.arraycopy(msg, 480, last, 0, 20);
        byte[] fin = new byte[24];
        System.arraycopy(last, 0, fin, 0, 20);
        fin[20] = 0; fin[21] = 0; fin[22] = 0x01; fin[23] = (byte) 0xF4;
        ResponseAPDU sig = send(0x80, 0x42, 0x00, 0x00, fin);
        assert sig.getSW() == 0x9000 : "SIGN_FINALIZE failed";
        byte[] sigData = sig.getData();
        assert sigData.length >= 64 : "Should return at least Ed25519 sig";
    }

    public void testChallengeNonceIncrements() throws Exception {
        setUp();
        ResponseAPDU c1 = send(0x80, 0x90, 0x00, 0x00, null);
        ResponseAPDU c2 = send(0x80, 0x90, 0x00, 0x00, null);
        assert c1.getSW() == 0x9000 && c2.getSW() == 0x9000;
        byte[] n1 = c1.getData(), n2 = c2.getData();
        // Counter (first 4 bytes) should differ
        assert n1[3] != n2[3] : "Challenge counter should increment";
    }
}
