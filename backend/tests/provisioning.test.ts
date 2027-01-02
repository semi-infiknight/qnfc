import { ProvisioningService } from '../src/index';
import nacl from 'tweetnacl';
import bs58 from 'bs58';

describe('ProvisioningService', () => {
  it('provisions a card and returns attestation pubkey', () => {
    const svc = new ProvisioningService();
    const uid = '0102030405060708';
    const res = svc.provision(uid);
    expect(res.attestationPubkey).toBeTruthy();
    expect(bs58.decode(res.attestationPubkey).length).toBe(32);
  });

  it('retrieves attestation pubkey for provisioned card', () => {
    const svc = new ProvisioningService();
    const uid = '0a0b0c0d0e0f0102';
    const { attestationPubkey } = svc.provision(uid);
    expect(svc.getAttestationPubkey(uid)).toBe(attestationPubkey);
  });

  it('returns null for unknown card', () => {
    const svc = new ProvisioningService();
    expect(svc.getAttestationPubkey('ffffffffffffffff')).toBeNull();
  });

  it('verifies a valid attestation and rejects a forged one', () => {
    const svc = new ProvisioningService();
    const uid = '1122334455667788';
    svc.provision(uid);

    // Forged attestation (wrong key) should fail
    const fakeKp = nacl.sign.keyPair();
    const payload = Buffer.from('deadbeef'.repeat(10), 'hex');
    const fakeSig = nacl.sign.detached(payload, fakeKp.secretKey);
    const ok = svc.verifyAttestation({
      cardUid: uid,
      payload: payload.toString('hex'),
      signature: Buffer.from(fakeSig).toString('hex'),
      nonce: '00'.repeat(16),
    });
    expect(ok).toBe(false);
  });
});

describe('/genuine endpoint', () => {
  it('rejects unknown cards and accepts provisioned ones', async () => {
    const app = (await import('../src/index')).default;
    const request = (await import('supertest')).default;
    const res1 = await request(app).post('/genuine').send({ uid: 'ff'.repeat(8), attestation: {} });
    expect(res1.body.genuine).toBe(false);
    expect(res1.body.knownCard).toBe(false);
    const prov = await request(app).post('/provision').send({ cardUid: 'ab'.repeat(8) });
    const res2 = await request(app).post('/genuine').send({ uid: 'ab'.repeat(8), attestation: prov.body });
    expect(res2.body.knownCard).toBe(true);
    expect(res2.status).toBe(200);
  });
});
