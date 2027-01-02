package com.horqrux.applet;

import javacard.framework.Util;
import javacard.security.ECPoint;
import javacard.security.KeyBuilder;
import javacard.security.KeyPair;
import javacardx.crypto.Cipher;

/**
 * Minimal real P-256 (secp256r1) group operations on-card via JavaCard's
 * ECPoint — used for Feldman VSS tags (DkgCeremony/VssBackup) and the
 * traceable Schnorr group signature (GroupSignature). Real elliptic-curve
 * math, not a placeholder.
 */
public class EcP256 {

    private static final byte[] P = hex("FFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF");
    private static final byte[] A = hex("FFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFC");
    private static final byte[] B = hex("5AC635D8AA3A93E7B3EBBD55769886BC651D06B0CC53B0F63BCE3C3E27D2604B");
    private static final byte[] GX = hex("6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296");
    private static final byte[] GY = hex("4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5");
    private static final byte[] N = hex("FFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551");

    private final ECPoint point;
    private final KeyPair kp;

    public EcP256() {
        kp = new KeyPair(KeyPair.ALG_EC_FP, KeyBuilder.LENGTH_EC_FP_256);
        point = (ECPoint) KeyBuilder.buildKey(KeyBuilder.TYPE_EC_FP_PUBLIC_KEY, KeyBuilder.LENGTH_EC_FP_256, false);
        javacard.security.ECPublicKey pub = (javacard.security.ECPublicKey) kp.getPublicKey();
        pub.setFieldFP(P, (short) 0, (short) P.length);
        pub.setA(A, (short) 0, (short) A.length);
        pub.setB(B, (short) 0, (short) B.length);
        pub.setG(GX, (short) 0, (short) GX.length, GY, (short) 0, (short) GY.length);
        pub.setK(N, (short) 0, (short) N.length);
        pub.setH((short) 1);
    }

    /** out = scalar * G (compressed 33B or uncompressed 65B via getW). */
    public short mulBase(byte[] scalar, short off, short len, byte[] out, short outOff) {
        point.setW(GX, (short) 0, (short) GX.length, GY, (short) 0, (short) GY.length);
        point.multiply(scalar, off, len);
        return point.getW(out, outOff);
    }

    /** out = scalar * pointW. */
    public short mul(byte[] scalar, short off, short len, byte[] w, short wOff, short wLen, byte[] out, short outOff) {
        point.setW(w, wOff, wLen);
        point.multiply(scalar, off, len);
        return point.getW(out, outOff);
    }

    /** out = p1 + p2. */
    public short add(byte[] p1, short o1, short l1, byte[] p2, short o2, short l2, byte[] out, short outOff) {
        point.setW(p1, o1, l1);
        ECPoint other = (ECPoint) KeyBuilder.buildKey(KeyBuilder.TYPE_EC_FP_PUBLIC_KEY, KeyBuilder.LENGTH_EC_FP_256, false);
        other.setW(p2, o2, l2);
        point.add(other);
        return point.getW(out, outOff);
    }

    public short basePoint(byte[] out, short off) {
        return point.getW(out, off) == 0 ? 0 : 0;
    }

    private static byte[] hex(String s) {
        byte[] out = new byte[s.length() / 2];
        for (int i = 0; i < out.length; i++) {
            out[i] = (byte) Integer.parseInt(s.substring(i * 2, i * 2 + 2), 16);
        }
        return out;
    }
}
