# Sealette

**A recommendation letter sealed to one office's `qor1`. Only that office can open it. A blinded hash on chain stops the writer swapping the text, or anyone guessing a short letter from the public hash.**

Formerly RecoSeal. The memo prefix on chain is still `recoseal-letter-v1`. Product lock: [SPEC.md](SPEC.md). What is new past the workshop: [DIFF_FROM_WORKSHOP.md](DIFF_FROM_WORKSHOP.md).

QoreChain *Build Before Q-Day* · **Encrypted Apps** · **testnet `qorechain-diana` only. Test QOR has no value.**

Built on the official [Workshop 3 QoreSeal demo](https://github.com/qorechain/build-before-qday/tree/main/workshop-3/01-qoreseal) (Apache-2.0, credited in [`apps/seal/NOTICE.md`](apps/seal/NOTICE.md)).
Kits: `@qorechain/qoreseal` 0.1.0, `@qorechain/qoresign` 0.1.0.

## How it works

1. The office registers its ML-DSA-87 signing key and ML-KEM-1024 encryption key on chain and signs a recipient card.
2. The writer reads the office's key from the chain, checks the card, and seals the letter **on their own machine** (hybrid ML-KEM-1024 + X25519, purpose `recoseal-letter-v1`).
3. The writer commits a hash on chain: a 1 uqor hybrid-signed transfer to the office with memo `recoseal-letter-v1:<sha256>`. New seals commit `sha256(salt || letter)`. The 32-byte salt is inside the envelope only. The recorded tx is the older unsalted `sha256(letter)`.
4. The office opens the envelope, recovers the salt and the letter, and compares the commitment with the on-chain memo → **MATCH**.
5. Refusals: an outsider (Eve) cannot open it; a one-bit tamper does not open; a letter opened with the wrong purpose does not open; a **swapped letter** fails the hash check → **REFUSED**. Without the salt, hashing a short letter does not find a v2 commit.

The chain never sees the letter or the envelope. It holds public keys and one hash. Details: [ARCHITECTURE.md](ARCHITECTURE.md) · [docs/THREAT.md](docs/THREAT.md) · proof: [PROOF.md](PROOF.md) · judges: [JUDGE.md](JUDGE.md).

## Run it (fresh clone)

Needs Node.js 20+. The checks below do not need a faucet or a key.

```sh
git clone https://github.com/DiveshK007/Sealette && cd Sealette/apps/seal
npm ci
npm test
node verify-public.mjs samples/letter.txt      # MATCH, unsalted v1, exit 0
node verify-public.mjs samples/swapped.txt     # REFUSED, exit 1
node seal.mjs help && node recoseal.mjs help
```

`npm test` includes that public REST check. Optional env names are in the repo-root `.env.example`. The CLI reads the process environment. It does not load a `.env` file.

To seal a **new** letter you need three throwaway accounts and test QOR on the writer. Keys stay in `~/.config/qday-w3/` (or `$QDAY_DIR`), mode 0600, never printed, never committed.

```sh
node seal.mjs init alice && node seal.mjs init bob && node seal.mjs init eve
node seal.mjs whoami
```

Copy alice's `qor1`. Open the [faucet](https://dashboard.qorechain.io/faucet), sign in, and paste the `qor1` (not an `0x` address). The faucet sends 100 test QOR once per account per 24 hours. Test QOR has no value. Then:

```sh
node seal.mjs register alice
node seal.mjs fund alice bob 3
node seal.mjs register bob
node recoseal.mjs seal alice bob samples/letter.txt    # salted v2, a new tx
node recoseal.mjs open bob                             # MATCH, prints the salt
node recoseal.mjs open eve                             # CANNOT OPEN
node recoseal.mjs swap alice bob samples/swapped.txt   # different letter, old commit
node recoseal.mjs open bob                             # REFUSED
```

That new tx is not the one in [PROOF.md](PROOF.md). The recorded commit stays the unsalted v1 run until you choose to add another row. Commands for that choice are in [DEPLOY_STEPS.md](DEPLOY_STEPS.md). Do not run `scripts/demo.sh` unless you mean to repeat the whole workshop path and spend test QOR.

## Addresses (testnet)

| Role | `qor1` |
| --- | --- |
| alice (writer) | `qor1eqyqrsettaa7pqtlef72wnqmkpq9mzvy0t5zfv` |
| bob (office) | `qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d` |
| eve (outsider) | `qor10lzrhx8x5eux8g26kdthpgz8zlua76q389n69w` |

Tx hashes: [PROOF.md](PROOF.md). That commit is unsalted v1. Re-check with no keys: `cd apps/seal && node verify-public.mjs samples/letter.txt`.

## Site and video

- **Site source:** `apps/web` — `/` (flow, in-browser QoreSeal with throwaway keys labelled not on chain, live chain verify), `/proof` (recorded run, keys and commit re-read from public REST), `/judges` (two-minute path). Locally: `npx --yes serve apps/web`. `npm run build:web` in `apps/seal` rebuilds `apps/web/qoreseal.js`.
- **Public host:** https://recoseal.vercel.app (the existing Vercel project; the hostname stays). On 2 Dec 2026 it returned HTTP 200 and still showed the previous RecoSeal title. Redeploy `apps/web` onto that project so `/`, `/proof`, and `/judges` match this tree. Command in [DEPLOY_STEPS.md](DEPLOY_STEPS.md).
- **Video:** https://github.com/DiveshK007/Sealette/releases/download/v1.0/recoseal-demo-1080p.mp4 (61 s, release `v1.0`). The file on the release still titles the piece RecoSeal. Source labels in `video/compositions/` now say Sealette. Re-render is a Divesh step; this repo does not claim the released mp4 was re-cut. [Claims table](docs/briefs/VIDEO.md).
- **Cover:** [`docs/media/cover.png`](docs/media/cover.png) (1920×1080, says Sealette, formerly RecoSeal).

## Repo

`apps/seal/` workshop copy + `recoseal.mjs` + `verify-public.mjs` · `apps/web/` site · `evidence/` raw run logs · `scripts/` demo, proof builder, CI kit check · `docs/` threat model, decisions, roadmap, video, submission fields · [AI_USAGE.md](AI_USAGE.md).

MIT © 2026 DiveshK007. Workshop code Apache-2.0 © its authors.
