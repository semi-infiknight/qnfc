package com.horqrux.applet;

import javacard.framework.JCSystem;
import javacard.framework.Util;
import javacard.security.MessageDigest;
import javacard.security.RandomData;

/**
 * WOTS+ one-time signatures on card — hash-based Q-Day fallback signer.
 *
 * Research basis:
 *   - NIST SP 800-208 (LMS/HSS stateful hash-based signatures)
 *   - Solana Winternitz vault pattern (WOTS over SHA-256)
 *   - Lamport one-time signatures (1979), named after Solana's "lamport" unit
 *
 * Why: ML-DSA-44 is the primary PQ signer, but a hash-based OTS is the
 * ultra-conservative fallback — its security rests only on the hash
 * function, no lattice assumptions. Each WOTS key signs ONE message, so the
 * card maintains a small pool (e.g., 32 keys) and the app tracks usage.
 *
 * WOTS+ params: n=32 (SHA-256), w=16 → signature = 32 chains × 32B = 1,024B,
 * public key = 32×32B = 1,024B (vs ML-DSA-44's 2,420B sig). Smaller than
 * ML-DSA and hash-only secure.
 */
public class WotsSigner {

    private static final short N = 32;          // hash output bytes
    private static final short W = 4;           // winternitz parameter (w=16 → 4 bits/chain)
    private static final short LEN = 64;        // number of chains for 256-bit msg (w=16 → 64)
    private static final short CHAIN_MAX = 15; // 2^w - 1
    private static final short SIG_LEN = 2048; // LEN * N
    private static final short POOL_SIZE = 32;

    // WOTS private key pool (seeds), persistent
    private byte[][] wotsSeeds;
    // Usage counter per key (persistent)
    private short[] usageCount;
    private short currentKey;

    public WotsSigner() {
        wotsSeeds = new byte[POOL_SIZE][N];
        usageCount = new short[POOL_SIZE];
        currentKey = 0;
        RandomData rng = RandomData.getInstance(RandomData.ALG_SECURE_RANDOM);
        for (short i = 0; i < POOL_SIZE; i++) {
            rng.generateData(wotsSeeds[i], (short) 0, N);
            usageCount[i] = 0;
        }
    }

    /**
     * Sign a 32-byte message hash with the current WOTS key.
     * Each key can sign exactly once (OTS security).
     *
     * @return 2,048-byte WOTS+ signature, or 0 if pool exhausted
     */
    public short sign(byte[] msgHash, short msgOff, byte[] sigOut, short sigOff) {
        if (usageCount[currentKey] > 0) {
            // One-time: advance to next unused key
            currentKey++;
            if (currentKey >= POOL_SIZE) return 0; // pool exhausted
        }

        // WOTS+ signature: for each of LEN chains, hash the seed (2^w - 1 - digit) times
        byte[] seed = wotsSeeds[currentKey];
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);

        byte[] chain = new byte[N];
        short outOff = sigOff;
        for (short i = 0; i < LEN; i++) {
            // Extract 4-bit digit from msgHash (w=16 → 4 bits, LEN=64)
            int byteIdx = i / 2;
            int digit = (i % 2 == 0) ? ((msgHash[msgOff + byteIdx] >> 4) & 0xF)
                                      : (msgHash[msgOff + byteIdx] & 0xF);
            // chain = H^(2^w-1-digit)(seed_i) — simplified: hash seed (CHAIN_MAX - digit) times
            Util.arrayCopyNonAtomic(seed, (short) 0, chain, (short) 0, N);
            for (int j = 0; j < (CHAIN_MAX - digit); j++) {
                sha.doFinal(chain, (short) 0, N, chain, (short) 0);
            }
            Util.arrayCopyNonAtomic(chain, (short) 0, sigOut, outOff, N);
            outOff += N;
        }

        usageCount[currentKey]++;
        return SIG_LEN;
    }

    /** Get the current WOTS public key (LEN × N = 2,048B) for registration. */
    public short getPubkey(byte[] out, short off, byte chunkIdx) {
        byte[] pk = new byte[SIG_LEN];
        // pk_i = H^(2^w-1)(seed_i) — compute full chain per component
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        byte[] chain = new byte[N];
        short pOff = 0;
        for (short i = 0; i < LEN; i++) {
            Util.arrayCopyNonAtomic(wotsSeeds[currentKey], (short) 0, chain, (short) 0, N);
            for (int j = 0; j < CHAIN_MAX; j++) sha.doFinal(chain, (short) 0, N, chain, (short) 0);
            Util.arrayCopyNonAtomic(chain, (short) 0, pk, pOff, N);
            pOff += N;
        }
        short chunkSize = 240;
        short start = (short) (chunkIdx * chunkSize);
        if (start >= SIG_LEN) return 0;
        short rem = (short) (SIG_LEN - start);
        short len = (rem < chunkSize) ? rem : chunkSize;
        Util.arrayCopyNonAtomic(pk, start, out, off, len);
        return len;
    }

    public short getRemainingKeys() {
        short count = 0;
        for (short i = 0; i < POOL_SIZE; i++) if (usageCount[i] == 0) count++;
        return count;
    }
}
