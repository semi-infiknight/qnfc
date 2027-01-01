# Release Guide — Shipping Horqrux

Three release tracks: **card firmware**, **mobile app**, **GitHub release**.

## 1. Card firmware (CAP file)

```bash
# Requires Oracle Java Card Development Kit 3.2+
export JC_HOME=/path/to/jcdk3.2.2
cd card && ./build.sh
# Output: card/build/cap/com_horqrux_applet.cap
```

Deploy to a physical JavaCard (NXP JCOP 4 / Infineon SLC38) via GlobalPlatformPro:

```bash
gp -install card/build/cap/com_horqrux_applet.cap
gp -install -instantiate -package A0:00:00:03:08:48:52:43:58 -applet A0:00:00:03:08:48:52:43:58:01 -create
```

Verify with an ACR122 reader:

```bash
pip install pyscard
python3 card/apdu-tests/test_protocol.py
```

## 2. Mobile app (Android — primary)

NFC IsoDep APDU is **Android-only**. iOS can read the card's NDEF (Solana Pay URL) but full signing needs an Apple ISO 7816 entitlement.

### Dev build (local testing)
```bash
cd mobile
npm install
npx expo run:android    # requires Android SDK + device with NFC
```

### EAS build (APK / AAB)
```bash
npm i -g eas-cli && eas login
cd mobile
eas build --platform android --profile preview    # APK for sideloading
eas build --platform android --profile production # AAB for Play Store
```

### Play Store (production)
```bash
eas submit --platform android --profile production
```
Requires: Google Play Developer account ($25 one-time), app signing key, privacy policy URL.

## 3. GitHub release (one command)

```bash
./scripts/release.sh 1.0.0
```

This tags `v1.0.0`, builds the CAP, type-checks the mobile app, pushes the tag, and creates a GitHub release with artifacts + release notes.

Manual equivalent:
```bash
git tag -a v1.0.0 -m "Horqrux 1.0.0"
git push origin v1.0.0
gh release create v1.0.0 --title "Horqrux 1.0.0" --notes "..." card/build/cap/*.cap
```

## 4. Hardware manufacturing

See [docs/HARDWARE.md](docs/HARDWARE.md). Order blank JavaCards (NXP JCOP 4), flash the CAP via GlobalPlatform, laminate into credit-card form factor. Unit cost ~$4-6 at 1K volume.

## Release checklist

- [ ] `JC_HOME` set, `card/build.sh` produces CAP
- [ ] `python3 card/apdu-tests/test_protocol.py` passes on physical card
- [ ] `cd mobile && npx tsc --noEmit` clean
- [ ] `eas build --platform android --profile preview` succeeds
- [ ] `./scripts/release.sh X.Y.Z` — tag + GitHub release created
- [ ] Release notes mention: PQC hybrid signing, threshold 2-of-2, anti-relay, Q-Day registry
