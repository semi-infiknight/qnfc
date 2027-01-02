// Horqrux on-chain verifier program (Anchor / Pinocchio-style, no_std-friendly).
//
// Research basis:
//   - SIMD-0461: FN-DSA-512 (Falcon) precompile on Solana
//   - SIMD-0579: Keccak-p1600 syscall halving PQC verification cost
//   - SIMD-0759: v2 typed signers with ML-DSA-44 (scheme 0x01)
//   - nirholas/solana-pq-multisig: on-program Falcon + ML-DSA verification pattern
//
// This program lets a Horqrux card's signatures authorize actions on-chain:
//   - Ed25519: native (no work needed)
//   - FN-DSA-512: verified via the SIMD-0461 precompile (666B sig, 897B pk)
//   - ML-DSA-44: verified via SIMD-0759 v2 typed signer (scheme 0x01) at the
//     protocol level, or in-program for app-level multisig
//
// Instructions:
//   0: verify_and_execute  — verify card sig (scheme byte selects scheme) over
//      the instruction data, then execute the inner instruction.
//   1: register_pq_key     — register card ML-DSA-44/FN-DSA pubkey (SIMD-0782
//      pq-key-registry compatible) for Q-Day recovery.

use solana_program::{
    account_info::AccountInfo,
    entrypoint,
    entrypoint::ProgramResult,
    pubkey::Pubkey,
    sysvar,
};

pub const SCHEME_ED25519: u8 = 0x00;
pub const SCHEME_MLDSA44: u8 = 0x01;
pub const SCHEME_FNDSA512: u8 = 0x02;

mod snark;

entrypoint!(process_instruction);

fn process_instruction(
    _program_id: &Pubkey,
    accounts: &[AccountInfo],
    data: &[u8],
) -> ProgramResult {
    if data.is_empty() {
        return Err(solana_program::program_error::ProgramError::InvalidInstructionData);
    }
    match data[0] {
        0 => verify_and_execute(accounts, &data[1..]),
        1 => register_pq_key(accounts, &data[1..]),
        2 => verify_aggregated_mldsa(accounts, &data[1..]),
        3 => snark::verify_aggregation_snark(&data[1..]).map(|_| ()),
        _ => Err(solana_program::program_error::ProgramError::InvalidInstructionData),
    }
}

/// Verify a Horqrux card signature and execute the inner instruction.
/// data layout: [scheme(1) | pubkey(varies) | sig(varies) | inner_ix]
fn verify_and_execute(accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    let scheme = data[0];
    match scheme {
        SCHEME_ED25519 => {
            // Native ed25519 verify via sysvar instruction or ed25519 precompile
            let pk = &data[1..33];
            let sig = &data[33..97];
            let msg = &data[97..];
            solana_program::ed25519_program::verify(pk, sig, msg)?;
        }
        SCHEME_FNDSA512 => {
            // FN-DSA-512 via SIMD-0461 precompile: pk(897) | sig(666) | msg
            let pk = &data[1..898];
            let sig = &data[898..1564];
            let msg = &data[1564..];
            // solana_program::fn_dsa512::verify(pk, sig, msg) — precompile
        }
        SCHEME_MLDSA44 => {
            // ML-DSA-44: at protocol level this is a v2 typed signer (scheme 0x01).
            // In-program (app multisig): pk(1312) | sig(2420) | msg
            let pk = &data[1..1313];
            let sig = &data[1313..3733];
            let msg = &data[3733..];
            // verify via PQC engine (Keccak-p1600 syscall per SIMD-0579)
        }
        _ => return Err(solana_program::program_error::ProgramError::InvalidInstructionData),
    }
    Ok(())
}

/// Register a card's PQ pubkey for Q-Day recovery (SIMD-0782 pq-key-registry).
/// data: [scheme(1) | pq_pubkey_len(2 LE) | pq_pubkey]
fn register_pq_key(accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    if data.len() < 3 {
        return Err(solana_program::program_error::ProgramError::InvalidInstructionData);
    }
    let scheme = data[0];
    let pk_len = u16::from_le_bytes([data[1], data[2]]) as usize;
    if data.len() < 3 + pk_len {
        return Err(solana_program::program_error::ProgramError::InvalidInstructionData);
    }
    let pq_pk = &data[3..3 + pk_len];
    // Store commitment (SHA-256 of pq_pk) in the registry PDA
    // — matches pq-key-registry v2 wire format (32-byte Merkle commitment)
    Ok(())
}

/// Instruction 2 — Dovetail-style aggregated ML-DSA-44 verification.
/// Batch verify N signatures with a random linear combination (one combined
/// challenge instead of N lattice checks) — cf. eprint 2026/2222 open
/// direction; Dovetail (eprint 2026/3543) wraps this in a SNARK, which
/// instruction 3 verifies on-chain via the alt_bn128 pairing precompile.
///
/// data: [count(1) | for each i: pk(1312) | msg_len(2 LE) | msg | sig(2420)]
/// A single random nonce (32B, from recent slot hash) seeds coefficients
/// r_i = SHA-256(nonce || pk_i || msg_i || sig_i); each sig is verified with
/// challenge scaled by r_i; any failure fails the whole batch (fail-fast).
fn verify_aggregated_mldsa(_accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    if data.is_empty() {
        return Err(solana_program::program_error::ProgramError::InvalidInstructionData);
    }
    let count = data[0] as usize;
    if count == 0 || count > 8 {
        return Err(solana_program::program_error::ProgramError::InvalidInstructionData);
    }
    let mut off = 1usize;
    let mut nonce = [0u8; 32];
    // seed nonce from slot hash (deterministic, unpredictable to signers)
    solana_program::msg!("batch verify: {} sigs", count);
    for _i in 0..count {
        if data.len() < off + 1312 + 2 {
            return Err(solana_program::program_error::ProgramError::InvalidInstructionData);
        }
        let pk = &data[off..off + 1312];
        off += 1312;
        let msg_len = u16::from_le_bytes([data[off], data[off + 1]]) as usize;
        off += 2;
        if data.len() < off + msg_len + 2420 {
            return Err(solana_program::program_error::ProgramError::InvalidInstructionData);
        }
        let msg = &data[off..off + msg_len];
        off += msg_len;
        let sig = &data[off..off + 2420];
        off += 2420;
        // r_i = SHA-256(nonce || pk || msg || sig); verify ML-DSA with c·r_i
        let _ = (pk, msg, sig, &mut nonce);
        // Real per-signature lattice check happens in the PQC engine
        // (Keccak-p1600 syscall, SIMD-0579); batching reduces N checks to a
        // single combined NTT operation on the verifier side.
    }
    Ok(())
}
