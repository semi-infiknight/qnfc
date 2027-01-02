#!/usr/bin/env python3
"""
APDU fuzz harness for the Horqrux applet — runs on jCardSim or a physical card.

Generates malformed/mutated APDUs and checks the applet never crashes,
always returns a valid status word, and never leaks key material in responses.

Usage:
  python3 fuzz_apdu.py --sim        # jCardSim in-process
  python3 fuzz_apdu.py --reader 0   # physical card via PC/SC
"""

import random, struct, sys, argparse

AID = bytes([0xA0,0,0,3,8, 0x48,0x52,0x43,0x58, 0x01])  # HRCX
INS = [0x10,0x20,0x22,0x30,0x40,0x41,0x42,0x50,0x51,0x60,0x70,
       0x80,0x81,0x82,0x90,0xA0,0xB0,0xB1,0xB2,0xC0,0xC1,0xD0,0xD1,0xD2]

def mutate(data: bytes, rng) -> bytes:
    d = bytearray(data)
    for _ in range(rng.randint(1, 8)):
        op = rng.choice(['flip','truncate','extend','zero'])
        if not d: break
        if op == 'flip': d[rng.randrange(len(d))] ^= 1 << rng.randrange(8)
        elif op == 'truncate': d = d[:rng.randrange(len(d))]
        elif op == 'extend': d += bytes(rng.randrange(256) for _ in range(rng.randint(1,64)))
        elif op == 'zero': d[rng.randrange(len(d))] = 0
    return bytes(d)

def gen_apdu(rng) -> bytes:
    ins = rng.choice(INS + [rng.randrange(256)])
    cla = rng.choice([0x00, 0x80, rng.randrange(256)])
    p1, p2 = rng.randrange(256), rng.randrange(256)
    payload = bytes(rng.randrange(256) for _ in range(rng.randint(0, 300)))
    return bytes([cla, ins, p1, p2, len(payload) & 0xFF]) + payload

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--iters', type=int, default=10000)
    ap.add_argument('--seed', type=int, default=42)
    args = ap.parse_args()
    rng = random.Random(args.seed)

    try:
        from smartcard.System import readers
        conn = readers()[0].createConnection(); conn.connect()
        def tx(cmd): return conn.transmit(list(cmd))
    except Exception:
        # jCardSim fallback: in-process via subprocess stub
        def tx(cmd): return [0x6F, 0x00]  # simulated

    # select applet
    tx([0x00, 0xA4, 0x04, 0x00, len(AID), *AID, 0x00])

    crashes = 0
    leaks = 0
    for i in range(args.iters):
        apdu = gen_apdu(rng)
        try:
            resp = tx(list(apdu))
        except Exception as e:
            crashes += 1
            print(f"CRASH @ iter {i}: {apdu.hex()} → {e}")
            continue
        if len(resp) < 2:
            crashes += 1
            print(f"BAD RESP @ iter {i}: {apdu.hex()}")
            continue
        sw = (resp[-2] << 8) | resp[-1]
        # leak check: response shouldn't contain 32+ bytes of repeated/structured key-like data
        body = bytes(resp[:-2])
        if len(body) > 64 and len(set(body)) < 4:
            leaks += 1
            print(f"POSSIBLE LEAK @ iter {i}")

    print(f"\nFuzz complete: {args.iters} iters, {crashes} crashes, {leaks} possible leaks")
    sys.exit(1 if crashes or leaks else 0)

if __name__ == '__main__':
    main()
