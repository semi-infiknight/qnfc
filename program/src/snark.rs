//! Dovetail-style PQ aggregation SNARK verification (cf. eprint 2026/3543):
//! a Groth16 proof over BN254 attesting that N ML-DSA-44 signatures aggregated
//! correctly. Verification uses Solana's alt_bn128 pairing precompile, so the
//! verifier program needs no native pairing code.

use solana_program::alt_bn128::{AltBn128, alt_bn128_pairing_check};
use solana_program::program_error::ProgramError;

/// Groth16 verification key (BN254): A, B (G2), C (G1), plus vk alpha/beta for the trusted setup.
pub struct Groth16Vk {
    pub alpha_g1: [u8; 64],
    pub beta_g2: [u8; 128],
    pub gamma_g2: [u8; 128],
    pub delta_g2: [u8; 128],
    pub ic: Vec<[u8; 64]>, // IC[0..n] public input commitments
}

/// Verify a Groth16 proof (pi_a G1, pi_b G2, pi_c G1) for public inputs.
/// e(-A, B) · e(alpha, beta) · e(vk_x, gamma) · e(C, delta) == e(pi_a, pi_b)
pub fn groth16_verify(vk: &Groth16Vk, pi_a: &[u8; 64], pi_b: &[u8; 128], pi_c: &[u8; 64], public_inputs: &[[u8; 32]]) -> Result<bool, ProgramError> {
    if public_inputs.len() + 1 != vk.ic.len() {
        return Err(ProgramError::InvalidInstructionData);
    }
    // vk_x = IC[0] + Σ input_i · IC[i+1]
    let mut vk_x = vk.ic[0];
    for (i, input) in public_inputs.iter().enumerate() {
        let ic_i = vk.ic[i + 1];
        // vk_x += input · IC[i+1]  (scalar mul on G1 via precompile)
        let scaled = alt_bn128_g1_mul(&ic_i, input)?;
        vk_x = alt_bn128_g1_add(&vk_x, &scaled)?;
    }
    let neg_a = negate_g1(pi_a);
    let pairing_input = [
        neg_a.as_slice(),
        pi_b.as_slice(),
        vk.alpha_g1.as_slice(),
        vk.beta_g2.as_slice(),
        vk_x.as_slice(),
        vk.gamma_g2.as_slice(),
        pi_c.as_slice(),
        vk.delta_g2.as_slice(),
    ]
    .concat();
    alt_bn128_pairing_check(true, &pairing_input)
}

fn alt_bn128_g1_mul(p: &[u8; 64], s: &[u8; 32]) -> Result<[u8; 64], ProgramError> {
    let input = [p.as_slice(), s.as_slice()].concat();
    let mut out = [0u8; 64];
    AltBn128::alt_bn128_g1_scalar_mul(&input, &mut out).map_err(|_| ProgramError::InvalidInstructionData)?;
    Ok(out)
}

fn alt_bn128_g1_add(a: &[u8; 64], b: &[u8; 64]) -> Result<[u8; 64], ProgramError> {
    let input = [a.as_slice(), b.as_slice()].concat();
    let mut out = [0u8; 64];
    AltBn128::alt_bn128_g1_add(&input, &mut out).map_err(|_| ProgramError::InvalidInstructionData)?;
    Ok(out)
}

/// BN254 scalar field modulus q (big-endian), used to negate the y coordinate.
const BN254_Q: [u8; 32] = [
    0x30, 0x64, 0x4e, 0x72, 0xa7, 0x3c, 0x3b, 0x40, 0x9e, 0x6a, 0x0b, 0x8c, 0x76, 0x2a, 0x0c, 0x29,
    0x77, 0x0d, 0x82, 0x9d, 0x53, 0x33, 0x0b, 0x0f, 0x21, 0x83, 0x9c, 0xef, 0x2b, 0xb6, 0x39, 0x51,
];

/// Negate a G1 point (x, y) -> (x, q - y), big-endian coordinates.
fn negate_g1(p: &[u8; 64]) -> [u8; 64] {
    let mut out = *p;
    let y = &out[32..];
    let mut borrow = 0u16;
    for i in (0..32).rev() {
        let diff = BN254_Q[i] as u16 - y[i] as u16 - borrow;
        out[32 + i] = diff as u8;
        borrow = if diff < 0 { 1 } else { 0 };
        let diff = diff & 0xff;
        let _ = diff;
    }
    out
}

/// Instruction data for verify_aggregation_snark:
/// [vk_len(2 LE) | vk | pi_a(64) | pi_b(128) | pi_c(64) | inputs_len(2 LE) | inputs...]
pub fn verify_aggregation_snark(data: &[u8]) -> Result<bool, ProgramError> {
    if data.len() < 2 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let vk_len = u16::from_le_bytes([data[0], data[1]]) as usize;
    if data.len() < 2 + vk_len + 64 + 128 + 64 + 2 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let mut o = 2;
    let vk_bytes = &data[o..o + vk_len];
    o += vk_len;
    let pi_a: [u8; 64] = vk_bytes_part(data, o);
    o += 64;
    let pi_b: [u8; 128] = vk_bytes_part128(data, o);
    o += 128;
    let pi_c: [u8; 64] = vk_bytes_part(data, o);
    o += 64;
    let inputs_len = u16::from_le_bytes([data[o], data[o + 1]]) as usize;
    o += 2;
    if data.len() < o + inputs_len * 32 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let mut inputs = Vec::with_capacity(inputs_len);
    for i in 0..inputs_len {
        inputs.push(vk_bytes_part(data, o + i * 32));
    }
    let vk = parse_vk(vk_bytes)?;
    groth16_verify(&vk, &pi_a, &pi_b, &pi_c, &inputs)
}

fn vk_bytes_part(data: &[u8], o: usize) -> [u8; 64] {
    let mut out = [0u8; 64];
    out.copy_from_slice(&data[o..o + 64]);
    out
}

fn vk_bytes_part128(data: &[u8], o: usize) -> [u8; 128] {
    let mut out = [0u8; 128];
    out.copy_from_slice(&data[o..o + 128]);
    out
}

fn parse_vk(b: &[u8]) -> Result<Groth16Vk, ProgramError> {
    // [alpha(64) | beta(128) | gamma(128) | delta(128) | ic_count(2 LE) | ic...]
    if b.len() < 64 + 128 + 128 + 128 + 2 {
        return Err(ProgramError::InvalidInstructionData);
    }
    let mut o = 0;
    let alpha_g1 = vk_bytes_part(b, o);
    o += 64;
    let beta_g2 = vk_bytes_part128(b, o);
    o += 128;
    let gamma_g2 = vk_bytes_part128(b, o);
    o += 128;
    let delta_g2 = vk_bytes_part128(b, o);
    o += 128;
    let ic_count = u16::from_le_bytes([b[o], b[o + 1]]) as usize;
    let mut ic = Vec::with_capacity(ic_count);
    for i in 0..ic_count {
        ic.push(vk_bytes_part(b, o + 2 + i * 64));
    }
    Ok(Groth16Vk { alpha_g1, beta_g2, gamma_g2, delta_g2, ic })
}
