# RecoSeal

[![ci](https://github.com/DiveshK007/Sealette/actions/workflows/ci.yml/badge.svg)](https://github.com/DiveshK007/Sealette/actions/workflows/ci.yml) ![testnet](https://img.shields.io/badge/network-qorechain--diana%20testnet-9e2a2b) ![license](https://img.shields.io/badge/license-MIT-blue)

![RecoSeal cover](docs/media/cover.png)

**A recommendation letter sealed to one office's `qor1`. Only that office can open it. A public hash on chain stops the writer from quietly swapping the text later.**

QoreChain *Build Before Q-Day* · **Encrypted Apps** · **testnet `qorechain-diana` only. Test QOR has no value.**

**Fest page:** https://build.qorechain.io/p/recoseal · **Live:** https://recoseal.vercel.app · **Proof:** https://recoseal.vercel.app/proof

Built on the official [Workshop 3 QoreSeal demo](https://github.com/qorechain/build-before-qday/tree/main/workshop-3/01-qoreseal) (Apache-2.0, credited in [`apps/seal/NOTICE.md`](apps/seal/NOTICE.md)).
Kits: `@qorechain/qoreseal` 0.1.0, `@qorechain/qoresign` 0.1.0.

## How it works

1. The office registers its ML-DSA-87 signing key and ML-KEM-1024 encryption key on chain and signs a recipient card.
2. The writer reads the office's key from the chain, checks the card, and seals the letter **on their own machine** (hybrid ML-KEM-1024 + X25519, purpose `recoseal-letter-v1`).
3. The writer commits `sha256(letter)` on chain: a 1 uqor hybrid-signed transfer to the office with memo `recoseal-letter-v1:<sha256>`.
4. The office opens the envelope, hashes the letter, and compares it with the on-chain commit → **MATCH**.
5. Refusals: an outsider (Eve) cannot open it; a one-bit tamper does not open; a letter opened with the wrong purpose does not open; a **swapped letter** fails the hash check → **REFUSED**.

The chain never sees the letter or the envelope. It holds public keys and one hash. Details: [ARCHITECTURE.md](ARCHITECTURE.md) · [docs/THREAT.md](docs/THREAT.md) · proof: [PROOF.md](PROOF.md) · judges: [JUDGE.md](JUDGE.md).

## Run it (fresh clone)

Needs Node.js 20+ and test QOR from the [faucet](https://dashboard.qorechain.io/faucet) (paste the `qor1`, not `0x`).

```sh
git clone https://github.com/DiveshK007/Sealette && cd Sealette/apps/seal
npm ci
npm test                       # offline: hash, memo, purpose binding
node seal.mjs help
node recoseal.mjs help
node seal.mjs init alice && node seal.mjs init bob && node seal.mjs init eve
# fund alice's qor1 at the faucet, then the whole path, saving output to evidence/:
../../scripts/demo.sh          # m1 = workshop path, m2 = RecoSeal; or run the steps by hand:
```

RecoSeal steps (after `node seal.mjs register alice`, `fund alice bob 3`, `register bob`):

```sh
node recoseal.mjs seal alice bob samples/letter.txt    # writer alice -> office bob, hash committed on chain
node recoseal.mjs open bob                             # MATCH
node recoseal.mjs open eve                             # CANNOT OPEN
node recoseal.mjs swap alice bob samples/swapped.txt   # different letter, reuses the old commit
node recoseal.mjs open bob                             # REFUSED: hash does not match
```

Keys stay in `~/.config/qday-w3/` (or `$QDAY_DIR`), readable only by you, never printed. Testnet throwaways only.

## Addresses (testnet)

| Role | `qor1` |
| --- | --- |
| alice (writer) | `qor1eqyqrsettaa7pqtlef72wnqmkpq9mzvy0t5zfv` |
| bob (office) | `qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d` |
| eve (outsider) | `qor10lzrhx8x5eux8g26kdthpgz8zlua76q389n69w` |

Tx hashes: [PROOF.md](PROOF.md) (generated from the run logs by `node scripts/build-proof.mjs`). Re-check with no keys: `cd apps/seal && node verify-public.mjs samples/letter.txt`.

## Site and video

- **Site:** **https://recoseal.vercel.app** ([/proof](https://recoseal.vercel.app/proof)). `/` explains the flow, runs QoreSeal in your browser with throwaway keys (labelled, not on chain), and verifies any letter against the live chain. `/proof` renders the recorded run and re-reads keys and the commit from public REST. Static files in `apps/web` (Vercel deploys on every push to `main`; root `vercel.json` serves `apps/web`); `npm run build:web` in `apps/seal` rebuilds the browser bundle.
- **Video:** https://github.com/DiveshK007/Sealette/releases/download/v1.0/recoseal-demo-1080p.mp4 (61 s). Built with HyperFrames in `video/` from the real run log, explorer and `/proof` captures; voice ElevenLabs, music Sascha Ende / ende.app (CC BY 4.0). [Claims table](docs/briefs/VIDEO.md).
- **Cover:** [`docs/media/cover.png`](docs/media/cover.png).

## Repo

`apps/seal/` workshop copy + `recoseal.mjs` + `verify-public.mjs` · `apps/web/` site · `evidence/` raw run logs · `scripts/` demo, proof builder, CI kit check · `docs/` threat model, decisions, roadmap, video, submission fields · [AI_USAGE.md](AI_USAGE.md).

MIT © 2026 DiveshK007. Workshop code Apache-2.0 © its authors.
