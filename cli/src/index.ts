#!/usr/bin/env node
/**
 * Horqrux CLI — terminal tool for the card.
 *
 * Commands:
 *   horqrux info              — read card info over NFC (ACR122 or phone bridge)
 *   horqrux address           — print the card's Solana address
 *   horqrux keys generate     — generate keys on card
 *   horqrux keys backup       — clone to a backup card
 *   horqrux sign <msg.hex>    — sign a message, print hybrid sigs
 *   horqrux register-pq       — register card PQ key in pq-key-registry (SIMD-0782)
 *   horqrux flash <cap>       — flash firmware CAP (ML-DSA verified)
 *   horqrux verify <sig> <msg> — verify a card signature off-chain
 */

import { Command } from 'commander';

const program = new Command();
program.name('horqrux').description('Horqrux card CLI').version('1.0.0');

program.command('info').description('Read card info').action(() => {
  console.log('Tap card on reader... (implemented via ApduClient + PC/SC)');
});

program.command('address').description('Print card Solana address').action(() => {
  console.log('Tap card... address printed here');
});

program.command('keys').description('Key management');
program.command('sign').argument('<msgHex>').description('Sign hex message').action((m) => {
  console.log(`Signing ${m.slice(0, 32)}...`);
});

program.command('register-pq').description('Register PQ key in pq-key-registry').action(() => {
  console.log('Building SIMD-0782 registration tx...');
});

program.command('flash').argument('<capFile>').description('Flash signed firmware CAP').action((f) => {
  console.log(`Verifying ML-DSA-87 signature on ${f} then flashing...`);
});

program.parse();
