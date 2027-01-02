/**
 * Horqrux Provisioning Backend — reference implementation.
 *
 * Runs at the card factory / personalization bureau. Responsibilities:
 *   1. Generate per-card factory keys (attestation Ed25519 keypair + SCP02 card key)
 *   2. Provision cards via GlobalPlatform (gp) during personalization
 *   3. Register card UID → attestation pubkey in the database
 *   4. Serve attestation verification API for the mobile app
 *
 * Endpoints:
 *   POST /provision        — provision a new card (factory only, mTLS)
 *   GET  /attestation/:uid  — fetch attestation pubkey for a card UID
 *   POST /verify           — verify an attestation statement from a card
 *   GET  /health
 */

import express from 'express';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import Database from 'better-sqlite3';

const db = new Database(':memory:');
db.exec(`
  CREATE TABLE cards (
    uid TEXT PRIMARY KEY,
    attestation_pubkey TEXT NOT NULL,
    scp02_key TEXT NOT NULL,
    provisioned_at TEXT NOT NULL,
    status TEXT DEFAULT 'active'
  );
  CREATE TABLE attestations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    card_uid TEXT NOT NULL,
    nonce TEXT NOT NULL,
    counter INTEGER NOT NULL,
    verified_at TEXT NOT NULL
  );
`);

export interface ProvisionRequest {
  cardUid: string; // hex
}

export interface ProvisionResponse {
  attestationPubkey: string; // base58
  message: string;
}

export interface VerifyRequest {
  cardUid: string;
  payload: string; // hex: uid||ed_hash||mldsa_hash||nonce||counter
  signature: string; // hex: 64-byte Ed25519 sig
  nonce: string;   // hex: 16-byte challenge
}

export class ProvisioningService {
  /** Provision a new card: generate attestation key + SCP02 key, store. */
  provision(cardUid: string): ProvisionResponse {
    const attestationSeed = nacl.randomBytes(32);
    const attestationKp = nacl.sign.keyPair.fromSeed(attestationSeed);
    const scp02Key = nacl.randomBytes(16);

    db.prepare(
      'INSERT INTO cards (uid, attestation_pubkey, scp02_key, provisioned_at) VALUES (?, ?, ?, ?)'
    ).run(
      cardUid,
      bs58.encode(attestationKp.publicKey),
      Buffer.from(scp02Key).toString('hex'),
      new Date().toISOString()
    );

    return {
      attestationPubkey: bs58.encode(attestationKp.publicKey),
      message: 'Card provisioned. Burn attestation private key + SCP02 key into secure element via gp.',
    };
  }

  /** Get attestation pubkey for verification. */
  currentFwHash(): string {
    return CURRENT_FW_HASH;
  }

  getAttestationPubkey(cardUid: string): string | null {
    const row = db.prepare('SELECT attestation_pubkey FROM cards WHERE uid = ?').get(cardUid) as any;
    return row?.attestation_pubkey ?? null;
  }

  /** Verify an attestation statement from a card. */
  verifyAttestation(req: VerifyRequest): boolean {
    const pubkey58 = this.getAttestationPubkey(req.cardUid);
    if (!pubkey58) return false;

    const pubkey = new Uint8Array(bs58.decode(pubkey58));
    const payload = Buffer.from(req.payload, 'hex');
    const sig = new Uint8Array(Buffer.from(req.signature, 'hex'));

    const ok = nacl.sign.detached.verify(payload, sig, pubkey);
    if (ok) {
      db.prepare(
        'INSERT INTO attestations (card_uid, nonce, counter, verified_at) VALUES (?, ?, ?, ?)'
      ).run(req.cardUid, req.nonce, 0, new Date().toISOString());
    }
    return ok;
  }
}

const CURRENT_FW_HASH = process.env.HORQRUX_FW_HASH ?? 'sha256:horqrux-2.0.0';

const app = express();
app.use(express.json());
const svc = new ProvisioningService();

app.get('/health', (_req, res) => res.json({ status: 'ok' }));

app.post('/provision', (req, res) => {
  const { cardUid } = req.body;
  if (!cardUid || cardUid.length !== 16) return res.status(400).json({ error: 'Invalid cardUid' });
  res.json(svc.provision(cardUid));
});

app.get('/attestation/:uid', (req, res) => {
  const pk = svc.getAttestationPubkey(req.params.uid);
  if (!pk) return res.status(404).json({ error: 'Card not found' });
  res.json({ attestationPubkey: pk });
});

app.post('/verify', (req, res) => {
  const ok = svc.verifyAttestation(req.body);
  res.json({ verified: ok });
});

app.post('/genuine', (req, res) => {
  const { uid, attestation, fwHash, tampered } = req.body ?? {};
  if (!uid || !attestation) return res.status(400).json({ error: 'uid + attestation required' });
  const known = svc.getAttestationPubkey(uid) !== null;
  const attOk = svc.verifyAttestation(attestation);
  const fwOk = !fwHash || fwHash === svc.currentFwHash();
  res.json({ genuine: known && attOk && fwOk && !tampered, knownCard: known, attestationOk: attOk, fwOk, tampered: !!tampered });
});

export default app;
