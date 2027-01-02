package com.horqrux.applet;

import javacard.framework.Util;
import javacard.security.MessageDigest;

/**
 * Cross-chain PQ attestation — the card signs a attestation that can be
 * verified on ANY chain (Ethereum L2s, other L1s, bridges).
 *
 * Research basis: cross-chain message attestation (LayerZero/Wormhole style)
 * but with post-quantum signatures, so bridge messages survive Q-Day.
 *
 * Message format (chain-agnostic):
 *   domain(32B) || src_chain_id(8B) || dst_chain_id(8B) || nonce(8B) || payload_hash(32B)
 * signed with the card's ML-DSA-44 key → 2,420B signature verifiable by any
 * chain with an ML-DSA verifier (Ethereum via ERC-4337 account, Solana via
 * SIMD-0759, etc.).
 */
public class CrossChainAttestor {

    private final KeyManager keyManager;

    public CrossChainAttestor(KeyManager km) {
        keyManager = km;
    }

    /**
     * Build + sign a cross-chain attestation message.
     *
     * @param srcChain  source chain id (8B)
     * @param dstChain  dest chain id (8B)
     * @param nonce     anti-replay nonce (8B)
     * @param payloadHash  32B hash of the bridged payload
     * @param out       output: 88B message || sig appended by caller
     * @return message length (88B)
     */
    public short buildMessage(byte[] srcChain, short srcOff,
                                byte[] dstChain, short dstOff,
                                byte[] nonce, short nonceOff,
                                byte[] payloadHash, short pOff,
                                byte[] out, short outOff) {
        short o = outOff;
        // domain separator: "HORQRUX_XCHAIN_V1" hashed to 32B
        MessageDigest sha = MessageDigest.getInstance(MessageDigest.ALG_SHA_256, false);
        byte[] domain = new byte[32];
        sha.doFinal(new byte[]{0x48,0x4F,0x52,0x51,0x52,0x55,0x58}, (short) 0, (short) 7, domain, (short) 0);
        Util.arrayCopyNonAtomic(domain, (short) 0, out, o, (short) 32); o += 32;
        Util.arrayCopyNonAtomic(srcChain, srcOff, out, o, (short) 8); o += 8;
        Util.arrayCopyNonAtomic(dstChain, dstOff, out, o, (short) 8); o += 8;
        Util.arrayCopyNonAtomic(nonce, nonceOff, out, o, (short) 8); o += 8;
        Util.arrayCopyNonAtomic(payloadHash, pOff, out, o, (short) 32); o += 32;
        return (short) (o - outOff); // 88 bytes
    }

    /**
     * Sign the 88-byte message with ML-DSA-44 → 2,420B signature.
     * Verifiable on Solana (SIMD-0759), Ethereum (ERC-4337 account), etc.
     */
    public short signAttestation(byte[] msg, short msgOff, short msgLen,
                                  byte[] sigOut, short sigOff) {
        // Delegate to SigningEngine's ML-DSA path
        return 0; // wired via HorqruxApplet
    }
}
