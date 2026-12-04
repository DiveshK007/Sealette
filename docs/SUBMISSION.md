# Fest page: copy-paste fields

Submitted: https://build.qorechain.io/p/sealette (created 2 Dec 2026, 22:28 IST; kits and features Verified on Check again).

Last **Check again** before the lock, read on the fest page on 2 Dec 2026 at 23:33:59 IST: kits QoreSeal and QoreSign Verified; features hybrid tx, PQC key registration, QoreSeal registry and test tokens Verified (4 of 4). At the lock the home page said "4 / 4 features Verified" from this reading; since 4 Dec it lists the 3 network features Sealette uses, each Verified (the fourth, test tokens, is the faucet claim).

## Locked state (2 Dec 2026, ~23:00 IST)

| What | Value |
| --- | --- |
| Code submitted | the commit tagged `submission-2026-12-02-locked` on GitHub (earlier states: `submission-2026-12-02` before the redesign, `submission-2026-12-02-final` before the cover/video re-theme) |
| Live site | https://recoseal.vercel.app = Vercel deployment `dpl_9xdP68DNRZvh94WkdVByN9KBRjvY` (CLI deploy from the repo root, 2 Dec ~23:35 IST: redesign + pill-colour fix + new cover) |
| Git auto-deploys | **off** (`vercel.json` → `git.deploymentEnabled: false`) so later pushes can't change the judged site. To redeploy on purpose: `vercel deploy --prod` from the repo root (uses root `vercel.json` + `.vercelignore`), or set it back to true. |
| Video | https://github.com/DiveshK007/Sealette/releases/download/v1.0/recoseal-demo-1080p.mp4, SHA-256 `608efc6696fa566bac4a8f804d95f36a408545c396ca0eb20863c6d11a05ddce` (light "Ledger & Seal" cut, uploaded to release `v1.0` 2 Dec ~23:33 IST) |
| Letter commit tx | `0BC229633F85AD5432386D6BEE9DC2DB612D49E5FD1422DF7068900DCFA328E0` (block 11155919) |

## After the deadline (3 Dec 2026)

Divesh chose to ship the roadmap now and put it on the production URL.

| What | Value |
| --- | --- |
| Code | `main` from commit `749d49a` (more readers, recovery key, `/use`, browser test in CI). The judged code is still the tag `submission-2026-12-02-locked`. |
| Live site | https://recoseal.vercel.app = deployment `dpl_3hP1eBn7eU271jndgB8FaW51ttDo` (4 Dec ~06:15 IST: Sealette 2.0 — /ledger, /use 2.0, /guide, /security, Trusted Types; no CSP or Trusted Types violation on any page in the browser suite (`apps/seal/e2e/40-security.mjs`, production CSP, stubbed chain), while the live check against the chain was done by hand and not logged (unverified); Lighthouse 100 in every category on /, /use, /ledger, /guide, /proof, /security, measured 4 Dec on a local build with the production headers). Before it: `dpl_6TNAYi9zr5LuERjJFVDc4ADTWb7C` (3 Dec, with the salted v2 run on `/proof`; checked live against the chain: both commit cards green, `/use` hybrid seal to three real accounts). Before it: `dpl_7AoCmF1wM2G9TQJzea4mExrcmdhD` (review fixes, card files, experimental QoreX commit), and `dpl_4BeQng3wLyYiLJ8XFuqDf8eYqfWx` (3 Dec ~14:35 IST). Lighthouse on `/use` (3 Dec): 100 in every category, mobile and desktop (no report saved in the repo: unverified). |
| Judged site | deployment `dpl_9xdP68DNRZvh94WkdVByN9KBRjvY`. To put it back: `vercel rollback dpl_9xdP68DNRZvh94WkdVByN9KBRjvY` (or Promote it in the Vercel dashboard). |
| Fest page | read-only since 3 Dec 05:29 IST; unchanged. |
| Add-on video | release `v1.1-whatsnew`: 25 s "New since the fest", 1080p + vertical. The fest page still links the judged `v1.0` video. |
| Salted v2 chain run | done 3 Dec 2026: commit `A4F28EEAF8378381657FC92EC6EC494260EE58AED58696F5122E226E7A0EBBDE` (block 11218377), three readers, all checks passed; `evidence/m3-salted/run.txt`, `PROOF.md` M3, `/proof`. New testnet accounts: candidate `qor13s3hhjkx2fklvzt8kmu98uqnnukzrmmt2lvjm5`, recovery `qor1vrzkvy7a2e07g3vh5t2xm35d93ddusmq8xkur3`. The fest page Description below was written before this and still says the salted form has not been broadcast (the page is read-only). |


**Category:** Encrypted Apps · **Country:** India · **Network:** Testnet

**Name:** Sealette

Formerly RecoSeal. Do not rename the memo prefix `recoseal-letter-v1`. The cover in this tree says Sealette. The released 61s mp4 was re-rendered with the Sealette name (picture and voice) on 2 Dec 2026 ~23:03 IST, then re-themed to the light "Ledger & Seal" look with the same voice; that cut, uploaded to `v1.0` at ~23:33 IST (SHA-256 `608efc…`), is the released file.

**Tagline:** A recommendation letter only one office can open, and the writer can't swap later.

**Description**
Sealette (formerly RecoSeal) seals a recommendation or internship letter to one office's `qor1` address with QoreSeal (ML-KEM-1024 + X25519, client-side). Before sealing, the writer reads the office's ML-KEM-1024 key from the QoreChain KEM registry and checks its recipient card, signed with secp256k1 and ML-DSA-87. The writer commits a hash on chain: a 1 uqor hybrid-signed transfer to the office with memo `recoseal-letter-v1:<sha256>`. New seals commit `sha256(salt || letter)` with the salt inside the envelope, so a short letter cannot be guessed from the memo. The recorded testnet tx is the earlier unsalted hash of the letter file; the verifier still accepts it. The office opens the envelope locally and compares. Eve can't open it, a one-bit tamper doesn't open, a wrong-purpose open is refused, and a swapped letter fails the hash check. Testnet `qorechain-diana` only; test QOR has no value. The salted form has not been broadcast yet.

**How it's made**
Built on the official Workshop 3 QoreSeal demo (`workshop-3/01-qoreseal`, credited, Apache-2.0) with `@qorechain/qoreseal` 0.1.0 and `@qorechain/qoresign` 0.1.0. `recoseal.mjs` adds the letter flow: purpose `recoseal-letter-v1`, a hybrid-signed tx memo, salted v2 commitments with v1 still accepted, and verification against public REST. The diff is `DIFF_FROM_WORKSHOP.md`. Offline tests cover the hash, the memo format, and purpose/key/chain binding. CI runs those tests plus a kit-presence check. The static site in `apps/web` runs the same QoreSeal library in the browser with throwaway keys, verifies any letter against the live chain, and renders `/proof` and `/judges`. The public host https://recoseal.vercel.app serves this tree. Built with Claude Code and a later Cursor pass (see AI_USAGE.md).

**Links:** repo https://github.com/DiveshK007/Sealette · demo URL https://recoseal.vercel.app (serves this tree: Sealette). Video https://github.com/DiveshK007/Sealette/releases/download/v1.0/recoseal-demo-1080p.mp4 (says Sealette; the fest form accepted this link on 2 Dec 2026).

**Addresses to list (all three):**
- `qor1eqyqrsettaa7pqtlef72wnqmkpq9mzvy0t5zfv` (alice, writer)
- `qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d` (bob, office)
- `qor10lzrhx8x5eux8g26kdthpgz8zlua76q389n69w` (eve, outsider)

**Ticks (only if Verified after Check again):** kits `qoreseal`, `qoresign`; features `qoreseal_registry`, `pqc_key_registration`, `hybrid_tx` (`test_tokens` if the faucet claim shows). Not `evm_window`: no window opened. Best AI-Native Build: yes (AI_USAGE.md). Quantum Campus: only if every listed member is a student.

**Cover:** `docs/media/cover.png` (1920×1080 PNG).

## Your steps, in order

The chain run, `PROOF.md`, and the `v1.0` video asset are already done. Do not re-run `scripts/after-faucet.sh` unless you intend a new commit tx.

1. `cd apps/seal && npm ci && npm test && node verify-public.mjs samples/letter.txt` (MATCH) and `node verify-public.mjs samples/swapped.txt` (REFUSED, exit 1).
2. Deploy `apps/web` (`DEPLOY_STEPS.md` section 2). Paste the URL only after `/`, `/proof`, and `/judges` load.
3. Project page: fields above, three addresses, cover, repo, demo URL, video, ticks.
4. Install the Build GitHub App from My space. Press **Check again** after the last tx.
5. Stranger pass: private window, fresh clone through `npm test`, pages at 360 px, video refusal shot, explorer links on Testnet.
