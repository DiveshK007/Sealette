# What Divesh still has to run

The sealed-letter path is already on testnet `qorechain-diana`. This file is only the steps that need your faucet login, your key directory, or a deploy account. Do not invent replacements for the hashes in `PROOF.md`.

Checked from public REST on 2 Dec 2026, with no keys (CI now re-reads all of it on every push and pull request: `scripts/verify-claims.mjs`, `docs/claims.json`):

- Commit `0BC229633F85AD5432386D6BEE9DC2DB612D49E5FD1422DF7068900DCFA328E0` is code 0 in block 11155919. Memo `recoseal-letter-v1:1225bf084296eda983ea02ba0ead8d320e8a0f3cd5a5ae926bd41a663f59f565`. Sender alice, receiver bob. That hash is `sha256` of `apps/seal/samples/letter.txt`.
- Alice and bob have ML-KEM-1024 (`mlkem1024`) and a Dilithium5 / ML-DSA-87 account key. Eve has neither.
- Alice's current KEM key was registered in block 11155912 (`603AC5299F8C5B638013E9E343A832DF7347E8CCCB00AD9AAAE0ABD356531763`, `MsgRegisterKEMKey`, code 0). That is the workshop rotation, not a failed tx.
- Video asset `https://github.com/DiveshK007/Sealette/releases/download/v1.0/recoseal-demo-1080p.mp4` was re-rendered on 2 Dec 2026 ~23:03 IST: picture and voice say Sealette ("formerly RecoSeal" on the end card). Same URL.

Site (from Vercel, not from chain REST; as of 4 Dec 2026): `https://recoseal.vercel.app` serves deployment `dpl_3hP1eBn7eU271jndgB8FaW51ttDo` (Sealette 2.0; see the Honesty table in `SPEC.md`). The judged state is `dpl_9xdP68DNRZvh94WkdVByN9KBRjvY` (2 Dec ~23:35 IST), which replaced the ~23:05 IST lock-in deploy `dpl_3eiQpo9t8a9uDeoSKajGZMp2K9eo` (`docs/decisions.md`); the later deploys are in `docs/SUBMISSION.md`. Git-triggered deploys are off (root `vercel.json`, `git.deploymentEnabled: false`), so redeploy on purpose with `vercel deploy --prod` from the repo root.

## 0. Env (no secrets in git)

```sh
# optional; defaults are already testnet
export QORE_REST=https://api-testnet.qore.host
export QDAY_DIR="$HOME/.config/qday-w3"
```

Names are listed in `.env.example`. The CLI does not read a `.env` file. Keys from the recorded run live only in `QDAY_DIR` on the machine that ran `node seal.mjs init`. They are not in this repo. If that directory is gone, use section 3 (new accounts), not the old hashes.

## 1. Re-check with no keys (anyone)

```sh
git clone https://github.com/DiveshK007/Sealette
cd Sealette/apps/seal
npm ci
npm test
node verify-public.mjs samples/letter.txt
node verify-public.mjs samples/swapped.txt
```

`letter.txt` prints `MATCH` and exits 0. `swapped.txt` prints `REFUSED` and exits 1. That exit code is the refusal.

Local site (no host account):

```sh
cd Sealette
npx --yes serve apps/web
```

Open `/`, `/proof`, and `/judges`. Footer on each page: testnet only, test QOR has no value.

## 2. Publish the site onto the existing Vercel project

Done: production was redeployed from this tree with `vercel deploy --prod` (2 Dec `dpl_3eiQpo9t8a9uDeoSKajGZMp2K9eo`, then the judged `dpl_9xdP68DNRZvh94WkdVByN9KBRjvY`; live now `dpl_3hP1eBn7eU271jndgB8FaW51ttDo`, lock-in deploy in `docs/decisions.md`, later ones in `docs/SUBMISSION.md`). Repeat only on purpose, from a machine logged into the Vercel account that owns `recoseal.vercel.app`:

```sh
cd Sealette
npx --yes vercel link
npx --yes vercel deploy --prod
```

Link the existing RecoSeal project so the hostname stays `https://recoseal.vercel.app`. Deploy from the repo root: the root `vercel.json` serves `apps/web` (`outputDirectory`) with the CSP headers and sets `cleanUrls`, and `.vercelignore` keeps the rest of the repo out of the upload, so `judges.html` is `/judges` and `proof.html` is `/proof`. Production already serves Sealette 2.0 (`dpl_3hP1eBn7eU271jndgB8FaW51ttDo`, see `SPEC.md`); the judged state is `dpl_9xdP68DNRZvh94WkdVByN9KBRjvY`.

## 2b. Repo description and topics

This environment's GitHub CLI is read-only, so the description and topics were not set. On your machine:

```sh
gh repo edit DiveshK007/Sealette \
  --description "Sealette (formerly RecoSeal): a recommendation letter sealed to one office qor1 with ML-KEM-1024. A blinded hash on QoreChain testnet stops a swapped or guessed letter. Testnet only. Test QOR has no value." \
  --add-topic qorechain \
  --add-topic post-quantum \
  --add-topic ml-kem \
  --add-topic encryption \
  --add-topic hackathon
```

## 3. Salted v2 on testnet

Done on 3 Dec 2026 with `scripts/demo.sh m3` (three readers; commit `A4F28EEAF8378381657FC92EC6EC494260EE58AED58696F5122E226E7A0EBBDE`, block 11218377; log `evidence/m3-salted/run.txt`). Repeat only if you mean a new commit. The steps below are the manual version. PROOF.md keeps the v1 table and adds M3. Do this only with the funded writer key already in `QDAY_DIR` (alice from the recorded run). It spends a little test QOR and writes a new hash. Do not replace the v1 table.

```sh
export QORE_REST=https://api-testnet.qore.host
export QDAY_DIR="$HOME/.config/qday-w3"
cd Sealette/apps/seal
node recoseal.mjs seal alice bob samples/letter.txt
node recoseal.mjs open bob
node recoseal.mjs open eve
node recoseal.mjs swap alice bob samples/swapped.txt
node recoseal.mjs open bob
```

`open bob` on the first seal should print `MATCH` and `salted v2`, plus a salt hex that is not on chain. Eve prints `CANNOT OPEN`. The swapped open prints `REFUSED`. Save the terminal to `evidence/m3-salted/run.txt` yourself if you want it in git. Never type a hash into the generated part of PROOF.md (between `<!-- proof:start -->` and `<!-- proof:end -->`) or into `apps/web/proof.json`. Run `node scripts/build-proof.mjs` from the repo root to rebuild them from `evidence/m1-workshop/run.txt`, `evidence/m2-recoseal/run.txt` and `evidence/m3-salted/run.txt` (fixed paths; a new folder is ignored). The rest of PROOF.md is written by hand, and CI checks every full tx hash in it (`scripts/verify-claims.mjs`). It reads only logs in the `$ node …` format that `scripts/demo.sh m3` writes. A new `evidence/m3-salted/run.txt` replaces the 3 Dec M3 table and `commitV2`, so keep the old log if you want that commit kept. Check it:

```sh
# salt hex is the line from `open bob`, not from the chain
node verify-public.mjs --salt <64 hex from open> samples/letter.txt
```

With `--salt`, that command checks the letter against `commitV2` in `apps/web/proof.json` (the M3 tx `A4F28EEA…`); without it, against the v1 commit `0BC22963…`. It never reads a new tx, so a salt from a new run prints `REFUSED`. For a new tx, compare the memo on the explorer with `sha256(salt || letter)` from the open output. `proof.json` is written by `node scripts/build-proof.mjs` from the logs (v1 from `evidence/m2-recoseal/run.txt`, `commitV2` from `evidence/m3-salted/run.txt`), so hand edits are overwritten, and replacing the M3 log replaces `commitV2`. Leave both logs as they are unless you mean to.

If `api-testnet.qore.host` rate-limits, `export QORE_REST=https://api-testnet-2.qore.host`.

## 4. Only if you must repeat the whole recorded path

Skip this if section 0's `QDAY_DIR` still has alice, bob, and eve and you are happy with `PROOF.md`. A new `scripts/demo.sh` spends test QOR and writes new hashes. Faucet: `https://dashboard.qorechain.io/faucet` (sign in, paste the `qor1`, not `0x`; in the recorded run alice had 100 test QOR from it).

```sh
cd Sealette/apps/seal
npm ci
node seal.mjs init alice
node seal.mjs init bob
node seal.mjs init eve
node seal.mjs whoami
```

Fund the alice `qor1` at the faucet, then:

```sh
export QORE_REST=https://api-testnet.qore.host
export QDAY_DIR="$HOME/.config/qday-w3"
cd Sealette
scripts/demo.sh
node scripts/build-proof.mjs
cd apps/seal
node verify-public.mjs samples/letter.txt
node verify-public.mjs samples/swapped.txt
```

`scripts/after-faucet.sh` does demo, proof, the public re-check, and `docs/media/make-video.sh`, then `git add -A`. It needs `vhs` for the unused raw cut. The shipped video is already the HyperFrames file on release `v1.0`. Do not run `after-faucet.sh` just to refresh docs.

If `api-testnet.qore.host` rate-limits, `export QORE_REST=https://api-testnet-2.qore.host` and rerun.

## 5. Video labels

`video/compositions/reveal.html` and `endcard.html` say Sealette, with "formerly RecoSeal" on the end card. The release `v1.0` mp4 was re-rendered on 2 Dec 2026 with the Sealette name in picture and voice (final light "Ledger & Seal" cut, SHA-256 in `docs/SUBMISSION.md`). It is the judged video, so nothing is left to do here. To rebuild it anyway, from `video/`:

```sh
npx hyperframes render
```

Watch the file before you replace the `v1.0` asset. Host it on the GitHub release, as before.

## 6. Fest page (you, in the browser)

Category Encrypted Apps. Country India. Copy is in `docs/SUBMISSION.md`.

- List all three `qor1`s (alice, bob, eve). Eve has no KEM key; she is the outsider in the refusal.
- Name on the form: Sealette. Formerly RecoSeal. Cover in this tree: `docs/media/cover.png` (1920×1080, says Sealette).
- Demo URL: `https://recoseal.vercel.app` (section 2 is done). The hostname is allowed to stay.
- Video: the `v1.0` release asset above. The fest form accepted this GitHub release URL on 2 Dec 2026 (`docs/SUBMISSION.md`); /p/sealette links it as Video.
- Ticks only if true after **Check again**: kits `qoreseal`, `qoresign`; features `qoreseal_registry`, `pqc_key_registration`, `hybrid_tx`. Do not tick `evm_window` (no window was opened). AI-Native needs `AI_USAGE.md`. Campus only if every listed member is a student.
- Press **Check again** after the last transaction you want counted. CI does not do this.

There is no separate submit button. The page locks at 23:59 UTC on 2 Dec 2026.
