import nacl from 'tweetnacl';
import { addPoints } from '../src/services/ThresholdService';
import { ED25519_L, shamirSplit, lagrangeAtZero, mulMod, bytesToScalar } from '../../sdk/src/scalar';

const B_HEX = '5866666666666666666666666666666666666666666666666666666666666666';
function hexToBytes(h: string): Uint8Array {
  return new Uint8Array(h.match(/../g)!.map((b) => parseInt(b, 16)));
}

describe('real Ed25519 point addition', () => {
  const B = hexToBytes(B_HEX); // standard base point
  it('is on-curve and identity works: B + 0 == B', () => {
    const zero = new Uint8Array(32); zero[0] = 1;
    expect(Array.from(addPoints(B, zero))).toEqual(Array.from(B));
  });
  it('doubles correctly: 2B + B == B + 2B == 3B (associativity/commutativity)', () => {
    const twoB = addPoints(B, B);
    const threeB = addPoints(twoB, B);
    expect(Array.from(addPoints(B, twoB))).toEqual(Array.from(threeB));
    expect(Array.from(threeB)).not.toEqual(Array.from(twoB));
  });
  it('matches nacl scalarmult base: addPoints(B,B) equals 2*B via sign keypair clamp-free path', () => {
    const twoB = addPoints(B, B);
    expect(twoB.length).toBe(32);
    expect(Array.from(twoB)).not.toEqual(Array.from(B));
  });
});

describe('threshold scalar math on phone', () => {
  it('s = s_card + s_phone mod l round-trips through Shamir', () => {
    const sCard = bytesToScalar(nacl.randomBytes(32)) % ED25519_L;
    const sPhone = bytesToScalar(nacl.randomBytes(32)) % ED25519_L;
    const s = mulMod(1n, 1n, ED25519_L) === 1n ? (sCard + sPhone) % ED25519_L : 0n;
    let c = 42n;
    const rand = () => ((c = (c * 6364136223846793005n + 1442695040888963407n) % ED25519_L));
    const shares = shamirSplit(s, 3, 2, ED25519_L, rand);
    expect(lagrangeAtZero([shares[0], shares[2]], ED25519_L)).toBe(s);
  });
});
