# Judges: the proof in one table (no keys needed)

Sealette, formerly RecoSeal. A recommendation letter is sealed to one office's on-chain post-quantum key; a hybrid-signed hash commit on QoreChain testnet stops the writer swapping it later. Testnet `qorechain-diana` only; test QOR has no value. The memo prefix on chain is `recoseal-letter-v1`.

Links: fest page https://build.qorechain.io/p/sealette · live site https://recoseal.vercel.app · proof https://recoseal.vercel.app/proof · judges https://recoseal.vercel.app/judges · video https://github.com/DiveshK007/Sealette/releases/download/v1.0/recoseal-demo-1080p.mp4

## Start here: the keyless path

From a fresh clone, with Node.js 20.19+ and no faucet, no account and no key:

```sh
git clone https://github.com/DiveshK007/Sealette && cd Sealette/apps/seal
npm ci && npm test
node verify-public.mjs samples/letter.txt     # MATCH, exit 0
node verify-public.mjs samples/swapped.txt    # REFUSED, exit 1
```

Exit 2 means your network could not reach the public testnet API (nothing was verified); `npm test` then skips its one live check and says why. CI re-reads the chain on every push.

## The proof table

The same table is on [/judges](https://recoseal.vercel.app/judges) and [/proof](https://recoseal.vercel.app/proof); all three are generated from [`docs/proof-table.json`](docs/proof-table.json). Every tx in it is re-read from public testnet REST in CI (`scripts/verify-claims.mjs`). Explorer links need `?network=testnet`; without it the explorer opens mainnet.

<!-- proof-table:start -->
**Anyone, no keys, no faucet (fresh clone, Node.js 20.19+)**

| Check | Command | Tx | Expected | Where |
| --- | --- | --- | --- | --- |
| Install and run the tests | `cd apps/seal && npm ci && npm test` | — | **SUCCESS** — all pass; the live tests read public testnet REST and are skipped, with the reason, if your network cannot reach it | your terminal / CI |
| The recorded letter matches the judged commit | `node verify-public.mjs samples/letter.txt` | [`0BC229633F…`](https://explore.qore.network/tx/0BC229633F85AD5432386D6BEE9DC2DB612D49E5FD1422DF7068900DCFA328E0?network=testnet) | **MATCH** — unsalted v1, exit 0 | your terminal |
| A swapped letter fails the same commit | `node verify-public.mjs samples/swapped.txt` | [`0BC229633F…`](https://explore.qore.network/tx/0BC229633F85AD5432386D6BEE9DC2DB612D49E5FD1422DF7068900DCFA328E0?network=testnet) | **REFUSED** — exit 1 | your terminal |
| The salted v2 commit matches the sample letter | `node verify-public.mjs --salt 4900b18800ba9dde1d89d949194ef1de6258499ad263f557a4b7284c8f083055 samples/letter.txt` | [`A4F28EEAF8…`](https://explore.qore.network/tx/A4F28EEAF8378381657FC92EC6EC494260EE58AED58696F5122E226E7A0EBBDE?network=testnet) | **MATCH** — salted v2, exit 0; the salt is public only because the sample letter is | your terminal |
| Every on-chain claim in the repo, re-read | `node scripts/verify-claims.mjs` | — | **SUCCESS** — run from the repo root; every cited tx, both commits, key heights, network policy | your terminal / CI |

**Recorded runs (needs the original testnet keys; read the raw log instead)**

| Check | Command | Tx | Expected | Where |
| --- | --- | --- | --- | --- |
| Writer commits the letter hash, unsalted v1 | `node recoseal.mjs seal alice bob samples/letter.txt` | [`0BC229633F…`](https://explore.qore.network/tx/0BC229633F85AD5432386D6BEE9DC2DB612D49E5FD1422DF7068900DCFA328E0?network=testnet) | **SUCCESS** — hybrid-signed 1 uqor writer → office, block 11155919 | `evidence/m2-recoseal/run.txt` |
| Office opens it | `node recoseal.mjs open bob` | — | **MATCH** — reads the commit above | `evidence/m2-recoseal/run.txt` |
| Outsider (Eve) tries to open it | `node recoseal.mjs open eve` | — | **REFUSED** — CANNOT OPEN | `evidence/m2-recoseal/run.txt` |
| One bit of an envelope flipped | `node seal.mjs tamper alice` | — | **REFUSED** — the envelope no longer opens | `evidence/m1-workshop/run.txt` |
| Opened under the wrong purpose or chain id | `node --test contract.test.mjs` | — | **REFUSED** — test 'purpose and chain are bound in'; the file also pins v1/v2 commitments, the envelope frame, truncated and tampered envelopes, and three readers | `apps/seal/contract.test.mjs` |
| Different letter, same old commit | `node recoseal.mjs swap alice bob samples/swapped.txt` | [`0BC229633F…`](https://explore.qore.network/tx/0BC229633F85AD5432386D6BEE9DC2DB612D49E5FD1422DF7068900DCFA328E0?network=testnet) | **REFUSED** — then open bob: the hash is not the memo | `evidence/m2-recoseal/run.txt` |
| Salted v2 commit, sealed to three readers | `node recoseal.mjs seal alice bob samples/letter.txt --also candidate --recovery recovery` | [`A4F28EEAF8…`](https://explore.qore.network/tx/A4F28EEAF8378381657FC92EC6EC494260EE58AED58696F5122E226E7A0EBBDE?network=testnet) | **SUCCESS** — block 11218377, 3 Dec 2026 (after the deadline) | `evidence/m3-salted/run.txt` |
| Office opens the v2 letter | `node recoseal.mjs open bob` | — | **MATCH** — salted v2 | `evidence/m3-salted/run.txt` |
| Candidate opens it | `node recoseal.mjs open candidate` | — | **MATCH** — as a reader | `evidence/m3-salted/run.txt` |
| Recovery key opens it | `node recoseal.mjs open recovery` | — | **MATCH** — as the recovery key | `evidence/m3-salted/run.txt` |
| Outsider (Eve) tries the v2 letter | `node recoseal.mjs open eve` | — | **REFUSED** — CANNOT OPEN | `evidence/m3-salted/run.txt` |
| Different letter, same v2 commit | `node recoseal.mjs swap alice bob samples/swapped.txt --also candidate --recovery recovery` | [`A4F28EEAF8…`](https://explore.qore.network/tx/A4F28EEAF8378381657FC92EC6EC494260EE58AED58696F5122E226E7A0EBBDE?network=testnet) | **REFUSED** — then open bob | `evidence/m3-salted/run.txt` |
<!-- proof-table:end -->

## Also worth a look

- [/proof](https://recoseal.vercel.app/proof) re-reads both commits, the key of every address and the chain's PQC policy live when you open it. The full step tables of each recorded run are in [PROOF.md](PROOF.md).
- The office's key, read directly: `curl https://api-testnet.qore.host/qorechain/pqc/v1/kem/qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d` (`mlkem1024`).
- [/ledger](https://recoseal.vercel.app/ledger?office=qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d): the letter commits the demo office received, read live, newest first. [/use](https://recoseal.vercel.app/use): seal to the office's real key in your browser; **Load the recorded letter → Open as a stranger** shows `CANNOT OPEN` on the real testnet envelope. [/security](https://recoseal.vercel.app/security): what is and is not hidden.

## What is judged, and what came after

The judged code is the tag `submission-2026-12-02-locked` (the unsalted v1 run of 2 Dec). The salted v2 commit with three readers (3 Dec) and Sealette 2.0 (`/ledger`, `/use` 2.0, `/guide`, `/security`, 4 Dec) were added after the deadline. The fest page is read-only since the deadline and its About still says the salted form has not been broadcast; that is stale (see [`docs/CLAIMS.md`](docs/CLAIMS.md)).

What is not the workshop: [DIFF_FROM_WORKSHOP.md](DIFF_FROM_WORKSHOP.md). The salted commitment is `apps/seal/letter.mjs` (`commitV2`, `matchLetter`). Code to read: `apps/seal/recoseal.mjs`.

Not claimed: mainnet, value, profit or ranking. Testnet only.
