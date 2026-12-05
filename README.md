# Sealette

[![ci](https://github.com/DiveshK007/Sealette/actions/workflows/ci.yml/badge.svg)](https://github.com/DiveshK007/Sealette/actions/workflows/ci.yml) ![testnet](https://img.shields.io/badge/network-qorechain--diana%20testnet-9e2a2b) ![license](https://img.shields.io/badge/license-MIT-blue)

![Sealette cover](docs/media/cover.png)

**A recommendation letter sealed to one office's `qor1`. Only that office (and readers the writer adds) can open it. A blinded hash on chain stops the writer swapping the text, or anyone guessing a short letter from the public hash.**

Formerly RecoSeal. The memo prefix on chain is still `recoseal-letter-v1`. Product lock: [SPEC.md](SPEC.md). What is new past the workshop: [DIFF_FROM_WORKSHOP.md](DIFF_FROM_WORKSHOP.md).

QoreChain *Build Before Q-Day* · **Encrypted Apps** · **testnet `qorechain-diana` only. Test QOR has no value.**

**Fest page:** https://build.qorechain.io/p/sealette · **Live:** https://recoseal.vercel.app · **Use it:** [/use](https://recoseal.vercel.app/use) · **Ledger:** [/ledger](https://recoseal.vercel.app/ledger) · **Get started:** [/guide](https://recoseal.vercel.app/guide) · **Proof:** [/proof](https://recoseal.vercel.app/proof) · **Security:** [/security](https://recoseal.vercel.app/security)

Judged code: tag [`submission-2026-12-02-locked`](https://github.com/DiveshK007/Sealette/tree/submission-2026-12-02-locked). `main` is **Sealette 2.0** (3–4 Dec, after the deadline): more readers and a recovery key, sealing and opening with real keys in the browser, a live letter ledger, a get-started guide, a security page, Trusted Types, and CLI `inbox`, `history` and envelope-only `open` that follow the same rules as the web. See [CHANGELOG.md](CHANGELOG.md).

Built on the official [Workshop 3 QoreSeal demo](https://github.com/qorechain/build-before-qday/tree/main/workshop-3/01-qoreseal) (Apache-2.0, credited in [`apps/seal/NOTICE.md`](apps/seal/NOTICE.md)).
Kits: `@qorechain/qoreseal` 0.1.0, `@qorechain/qoresign` 0.1.0.

## How it works

1. The office registers its ML-DSA-87 signing key and ML-KEM-1024 encryption key on chain and signs a recipient card.
2. The writer reads the office's key from the chain, checks the card, and seals the letter **on their own machine** (hybrid ML-KEM-1024 + X25519, purpose `recoseal-letter-v1`).
3. The writer commits a hash on chain: a 1 uqor hybrid-signed transfer to the office with memo `recoseal-letter-v1:<sha256>`. New seals commit `sha256(salt || letter)`. The 32-byte salt is inside the envelope only. The judged 2 Dec commit `0BC22963…` is the older unsalted `sha256(letter)`; the 3 Dec commit `A4F28EEA…` is salted v2.
4. The office opens the envelope, recovers the salt and the letter, and compares the commitment with the on-chain memo → **MATCH**.
5. Refusals: an outsider (Eve) cannot open it; a one-bit tamper does not open; a letter opened with the wrong purpose does not open; a **swapped letter** fails the hash check → **REFUSED**. Without the salt, hashing a short letter does not find a v2 commit.
6. More readers (3 Dec): the same envelope can also go to the candidate and to an institution **recovery key**, so a lost office key doesn't lose the letter. Each opens it and gets the same MATCH.
7. In the browser (3 Dec, [`/use`](https://recoseal.vercel.app/use)): seal to an office's real on-chain key, and open with a decrypt-only key file. The page never holds a signing key: the commit goes through the QoreX wallet (experimental) or `recoseal.mjs commit … --yes`. Since 4 Dec the envelope and a key are enough: the page finds the commit on chain by its hash (the earliest commit of that hash counts; later copies are flagged).
8. Tracking (4 Dec, [`/ledger`](https://recoseal.vercel.app/ledger)): the Sealette commits an office has received, or a writer has sent, read live from the chain, newest first (Load older reads further back; the page says when older transfers were not read or the public nodes no longer serve them). A status link (`/ledger?office=…&writer=…`) lets a candidate check that their letter was committed without ever seeing it. Offices can paste the writers they expect and see who has committed.

The chain never sees the letter or the envelope. It holds public keys and one hash. Details: [ARCHITECTURE.md](ARCHITECTURE.md) · [docs/THREAT.md](docs/THREAT.md) · proof: [PROOF.md](PROOF.md) · judges: [JUDGE.md](JUDGE.md).

## Run it (fresh clone)

Needs Node.js 20.19+ (the pinned crypto packages require it). The checks below do not need a faucet or a key.

```sh
git clone https://github.com/DiveshK007/Sealette && cd Sealette/apps/seal
npm ci
npm test
node verify-public.mjs samples/letter.txt      # MATCH, unsalted v1, exit 0
node verify-public.mjs samples/swapped.txt     # REFUSED, exit 1
node seal.mjs help && node recoseal.mjs help
```

`npm test` includes that public REST check. If your network cannot reach the public testnet API, `verify-public.mjs` exits 2 ("nothing was verified", not REFUSED) and `npm test` skips that one check with the reason; CI re-reads the chain on every push and pull request. Optional env names are in the repo-root `.env.example`. The CLI reads the process environment. It does not load a `.env` file.

To seal a **new** letter you need three throwaway accounts and test QOR on the writer. Keys stay in `~/.config/qday-w3/` (or `$QDAY_DIR`), mode 0600, never printed, never committed.

```sh
node seal.mjs init alice && node seal.mjs init bob && node seal.mjs init eve
node seal.mjs whoami
```

Copy alice's `qor1`. Open the [faucet](https://dashboard.qorechain.io/faucet), sign in, and paste the `qor1` (not an `0x` address). In the recorded run alice had 100 test QOR from the faucet (`evidence/m1-workshop/run.txt`). Test QOR has no value. Then:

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

More readers, the website flow, and opening in the browser:

```sh
node recoseal.mjs seal alice bob samples/letter.txt --also candidate --recovery recovery   # one envelope, three readers
node recoseal.mjs open candidate                       # MATCH (any listed reader)
node recoseal.mjs commit alice ~/Downloads/<id>.json --yes   # shows the memo, then signs + sends it for a letter sealed on /use
node recoseal.mjs export-key bob                       # decrypt-only key file for /use → "Open with your key"
```

Track letters from the CLI (read-only, nothing is signed or sent; `inbox` and `history` need no keys when given a `qor1` address, `open` decrypts with the reader's key):

```sh
node recoseal.mjs inbox bob                            # Sealette commits among the office's newest 50 transfers (--all: up to 10 pages); copies flagged, a partial read is said so
node recoseal.mjs history alice                        # the same for commits the writer sent
node recoseal.mjs open bob letters/<id>.qoreseal       # open with just the envelope: the commit is found on chain by hash
```

`export-key` writes `~/.config/qday-w3/open-keys/<name>.json`: QoreSeal seeds, not the mnemonic. It opens letters, it cannot sign or move funds. Keep it secret anyway.

A run like that, with three readers, is recorded as M3 in [PROOF.md](PROOF.md) (3 Dec, `scripts/demo.sh m3`). Each run makes a new tx and spends a little test QOR.

## Addresses (testnet)

| Role | `qor1` |
| --- | --- |
| alice (writer) | `qor1eqyqrsettaa7pqtlef72wnqmkpq9mzvy0t5zfv` |
| bob (office) | `qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d` |
| eve (outsider) | `qor10lzrhx8x5eux8g26kdthpgz8zlua76q389n69w` |
| candidate (reader, 3 Dec) | `qor13s3hhjkx2fklvzt8kmu98uqnnukzrmmt2lvjm5` |
| recovery key (3 Dec) | `qor1vrzkvy7a2e07g3vh5t2xm35d93ddusmq8xkur3` |

Tx hashes: [PROOF.md](PROOF.md). The judged commit `0BC22963…` is unsalted v1; the 3 Dec commit `A4F28EEA…` is salted v2. Re-check with no keys: `cd apps/seal && node verify-public.mjs samples/letter.txt` (v1) and `node verify-public.mjs --salt 4900b18800ba9dde1d89d949194ef1de6258499ad263f557a4b7284c8f083055 samples/letter.txt` (v2).

## Site and video

- **Site:** **https://recoseal.vercel.app** ([/use](https://recoseal.vercel.app/use), [/proof](https://recoseal.vercel.app/proof), [/judges](https://recoseal.vercel.app/judges)). `/` explains the flow, runs QoreSeal in the browser with throwaway keys (labelled not on chain; office, candidate and recovery key as readers), and verifies a letter against the live chain. `/use` seals to real on-chain keys and opens with your key file. `/proof` re-reads the recorded runs. `/judges` is the two-minute path. Static files in `apps/web`; root `vercel.json` serves them with a strict CSP. Git-triggered deploys are **off** during judging: deploy on purpose with `vercel deploy --prod` from the repo root. `npm run build:web` in `apps/seal` rebuilds the browser bundle.
- **Browser test:** `cd apps/seal && node e2e-web.mjs` (Node 22, Chrome) drives every page in headless Chrome under the production CSP (Trusted Types included), with the testnet API stubbed: 200+ checks across the core flows and one file per feature in `apps/seal/e2e/`. CI runs it on every push to `main` and on every pull request. `npm test` adds unit tests and browser/CLI parity tests.
- **Live check:** `node scripts/check-live-site.mjs` checks production itself: every file in `apps/web` at the checked-out commit is served byte for byte, the `vercel.json` headers are on every response, and in headless Chrome against the real testnet API `/proof` and `/ledger` re-read both recorded commits. CI runs it daily (06:17 UTC) and on manual runs, with the full test job. GitHub notifies the account that last edited the schedule when a scheduled run fails.
- **Video:** 61 s motion-graphics cut ([docs/briefs/VIDEO.md](docs/briefs/VIDEO.md)), titled Sealette (formerly RecoSeal). It shows the recorded v1 run. Earlier cuts are in `docs/media/v1`–`v3`.
- **Add-on video (3 Dec):** 25 s "New since the fest" ([1080p](https://github.com/DiveshK007/Sealette/releases/download/v1.1-whatsnew/sealette-whatsnew-1080p.mp4), [vertical](https://github.com/DiveshK007/Sealette/releases/download/v1.1-whatsnew/sealette-whatsnew-vertical.mp4)): more readers and `/use`, from live captures of the site.
- **Sealette 2.0 film (4 Dec):** 57 s ([1080p](https://github.com/DiveshK007/Sealette/releases/download/v2.0-film/sealette-2-1080p.mp4)): `/use`, `/ledger`, opening with an envelope and a key, the live PQC policy and `/security`, from live captures. Source in `video-2/`.
- **Cover:** [`docs/media/cover.png`](docs/media/cover.png) (1920×1080, says Sealette, formerly RecoSeal).

## Repo

`apps/seal/` workshop copy + `recoseal.mjs` + `verify-public.mjs` + `e2e-web.mjs` · `apps/web/` site · `evidence/` raw run logs · `scripts/` demo, proof builder, CI kit check · `docs/` threat model, decisions, roadmap, video, submission fields · [AI_USAGE.md](AI_USAGE.md).

MIT © 2026 DiveshK007. Workshop code Apache-2.0 © its authors.
