#!/usr/bin/env python3
"""
Horqrux APDU Protocol Tests — uses a virtual smart card or physical reader
to validate the APDU protocol against the card applet.

Requirements: pip install pyscard
Usage: python3 test_protocol.py [--reader "ACS ACR122"]
"""

import sys
import struct
import argparse
from smartcard.System import readers
from smartcard.util import toHexString

HORQRUX_AID = bytes([0xA0, 0x00, 0x00, 0x03, 0x08, 0x48, 0x52, 0x43, 0x58, 0x01])
CLA = 0x80

INS_GET_INFO = 0x10
INS_GENERATE_KEYS = 0x20
INS_GET_PUBKEY = 0x30
INS_SIGN_TX_BEGIN = 0x40
INS_SIGN_TX_CHUNK = 0x41
INS_SIGN_TX_FINALIZE = 0x42
INS_VERIFY_PIN = 0x50


def select_applet(conn):
    apdu = [0x00, 0xA4, 0x04, 0x00, len(HORQRUX_AID)] + list(HORQRUX_AID) + [0x00]
    data, sw1, sw2 = conn.transmit(apdu)
    assert (sw1 << 8 | sw2) == 0x9000, f"SELECT failed: {sw1:02X}{sw2:02X}"
    print(f"[OK] SELECT: {toHexString(data)}")


def get_info(conn):
    apdu = [CLA, INS_GET_INFO, 0x00, 0x00, 0x00]
    data, sw1, sw2 = conn.transmit(apdu)
    assert (sw1 << 8 | sw2) == 0x9000, f"GET_INFO failed: {sw1:02X}{sw2:02X}"
    print(f"[OK] GET_INFO: version={data[0]}.{data[1]}.{data[2]}, schemes={data[3]:02X}{data[4]:02X}")
    return data


def verify_pin(conn, pin="0000"):
    pin_bytes = [ord(c) for c in pin]
    apdu = [CLA, INS_VERIFY_PIN, 0x00, 0x00, len(pin_bytes)] + pin_bytes + [0x01]
    data, sw1, sw2 = conn.transmit(apdu)
    sw = (sw1 << 8) | sw2
    if sw == 0x9000:
        print(f"[OK] PIN verified, {data[0]} tries remaining")
        return True
    print(f"[FAIL] PIN wrong: SW={sw1:02X}{sw2:02X}, {sw & 0x0F} tries remaining")
    return False


def generate_keys(conn):
    apdu = [CLA, INS_GENERATE_KEYS, 0x00, 0x00, 0x00]
    data, sw1, sw2 = conn.transmit(apdu)
    assert (sw1 << 8 | sw2) == 0x9000, f"GENERATE_KEYS failed: {sw1:02X}{sw2:02X}"
    status = data[0]
    print(f"[OK] GENERATE_KEYS: status={status}")
    return status == 0


def get_ed25519_pubkey(conn):
    apdu = [CLA, INS_GET_PUBKEY, 0x01, 0x00, 0x20]
    data, sw1, sw2 = conn.transmit(apdu)
    assert (sw1 << 8 | sw2) == 0x9000, f"GET_PUBKEY failed: {sw1:02X}{sw2:02X}"
    assert len(data) == 32, f"Expected 32-byte Ed25519 pubkey, got {len(data)}"
    print(f"[OK] Ed25519 pubkey: {toHexString(data)}")
    return bytes(data)


def get_mldsa_pubkey(conn):
    pk = b""
    for chunk_idx in range(6):  # 1312 / 240 = 5.47 → 6 chunks
        apdu = [CLA, INS_GET_PUBKEY, 0x02, chunk_idx, 0x00]
        data, sw1, sw2 = conn.transmit(apdu)
        if (sw1 << 8 | sw2) != 0x9000:
            break
        pk += bytes(data)
    assert len(pk) >= 1312, f"Expected 1312-byte ML-DSA pubkey, got {len(pk)}"
    print(f"[OK] ML-DSA-44 pubkey: {len(pk)} bytes, first 16: {toHexString(pk[:16])}")
    return pk[:1312]


def sign_test_tx(conn, msg=b"\x01" * 100):
    # BEGIN
    meta = struct.pack(">I", len(msg)) + bytes([1, 0, 0x80, 0])
    apdu = [CLA, INS_SIGN_TX_BEGIN, 0x00, 0x00, len(meta)] + list(meta) + [0x02]
    data, sw1, sw2 = conn.transmit(apdu)
    assert (sw1 << 8 | sw2) == 0x9000, f"SIGN_TX_BEGIN failed: {sw1:02X}{sw2:02X}"
    print(f"[OK] SIGN_TX_BEGIN: session={data[0]:02X}{data[1]:02X}")

    # CHUNKS (100 bytes fits in one chunk, but test multi-chunk with larger msg)
    msg = b"\xAA" * 500
    meta = struct.pack(">I", len(msg)) + bytes([1, 0, 0x80, 0])
    apdu = [CLA, INS_SIGN_TX_BEGIN, 0x00, 0x00, len(meta)] + list(meta) + [0x02]
    data, sw1, sw2 = conn.transmit(apdu)
    assert (sw1 << 8 | sw2) == 0x9000

    chunk_size = 240
    num_full = len(msg) // chunk_size
    for i in range(num_full):
        chunk = msg[i * chunk_size:(i + 1) * chunk_size]
        apdu = [CLA, INS_SIGN_TX_CHUNK, i & 0xFF, 0x00, len(chunk)] + list(chunk) + [0x00]
        data, sw1, sw2 = conn.transmit(apdu)
        assert (sw1 << 8 | sw2) == 0x9000, f"CHUNK {i} failed: {sw1:02X}{sw2:02X}"

    # FINALIZE
    remainder = msg[num_full * chunk_size:]
    final_data = remainder + struct.pack(">I", len(msg))
    apdu = [CLA, INS_SIGN_TX_FINALIZE, 0x00, 0x00, len(final_data)] + list(final_data)
    data, sw1, sw2 = conn.transmit(apdu)
    assert (sw1 << 8 | sw2) == 0x9000, f"SIGN_TX_FINALIZE failed: {sw1:02X}{sw2:02X}"
    ed_sig = bytes(data[:64])
    ml_len = struct.unpack(">H", bytes(data[64:66]))[0]
    ml_sig = bytes(data[66:66 + ml_len])
    print(f"[OK] Signatures: Ed25519={len(ed_sig)}B, ML-DSA-44={len(ml_sig)}B")
    assert len(ed_sig) == 64
    assert len(ml_sig) == 2420


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reader", default=None, help="Reader name substring")
    args = parser.parse_args()

    r = readers()
    print(f"Available readers: {[str(x) for x in r]}")
    conn = r[0].createConnection()
    if args.reader:
        for reader in r:
            if args.reader.lower() in str(reader).lower():
                conn = reader.createConnection()
                break
    conn.connect()
    print(f"Connected to: {conn.getReaderName()}")

    select_applet(conn)
    get_info(conn)
    assert verify_pin(conn), "PIN verification failed"
    generate_keys(conn)
    get_ed25519_pubkey(conn)
    get_mldsa_pubkey(conn)
    sign_test_tx(conn)

    print("\n=== All tests passed ===")


if __name__ == "__main__":
    main()
