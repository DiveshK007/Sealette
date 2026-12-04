# Claim audit (T1, 4 Dec 2026)

One source of truth for what Sealette says about itself: the repo and the testnet explorer. This file records how the claims were checked, what was corrected, and what is not claimed.

## How every claim was checked

1. **On-chain claims are re-read from the chain on every push and pull request.** `scripts/verify-claims.mjs` (CI step "verify-claims") asks the public testnet REST (`api-testnet.qore.host`, falling back to `api-testnet-2`) and checks:
   - the node answers for `qorechain-diana`;
   - every full tx hash cited in the docs, the site (`apps/web`) and the raw logs (`evidence/`) exists there with code 0 — 16 txs in the CI run of PR #12;
   - each recorded step sent the message types its command sends (key registration, funding, rotation, letter commit);
   - the facts in [`docs/claims.json`](claims.json): both letter commits (block, memo, writer → office, 1 uqor, ML-DSA-87 hybrid layer), the registered ML-KEM-1024 keys (office at block 11155906, writer's current key at 11155912, candidate, recovery key), that the outsider has no key, and the chain's PQC policy values shown on `/proof`.

   It exits non-zero if any fact fails, and with code 2 ("nothing verified") if the API cannot be reached, so a CI pass means the chain really was read. Explorer links use `https://explore.qore.network/tx/<hash>?network=testnet`. The explorer UI itself was not opened during this audit: the machine it ran on could not reach `explore.qore.network`; the same data was read from public REST in CI.

2. **Every sentence a juror can check was listed and challenged.** Six readers went through `README.md`, `SPEC.md`, `PROOF.md`, `JUDGE.md`, `DIFF_FROM_WORKSHOP.md`, `AI_USAGE.md`, `ARCHITECTURE.md`, `DEPLOY_STEPS.md`, `CHANGELOG.md`, the `docs/` folder, every page in `apps/web` (`/`, `/use`, `/ledger`, `/guide`, `/proof`, `/judges`, `/security`, 404) and the fest page About text, and listed 853 factual claims. Each claim flagged as stale, false, unverifiable or overclaimed went to two independent skeptics whose job was to show it was fine; 96 survived and were corrected, plus follow-up fixes so that the docs and the pages say the same thing.

## What was corrected (examples)

- "Only that office can open it" → "only that office (and readers the writer adds)": since 3 Dec an envelope can also go to a candidate and a recovery key.
- "Every Sealette commit an office received" → the commits found among the transactions read, newest first: `/ledger` and `recoseal.mjs inbox/history` read a set number of pages and say so when older history was not read.
- The faucet's per-account limit was stated without a source; now only what the recorded run shows (it started from 100 test QOR).
- Node.js requirement: the pinned crypto packages need 20.19 or newer, not "20+".
- The testnet's EVM chain ID 9800 now cites its source (QoreChain's QoreX dApp guide); Sealette itself uses no EVM.
- Stale statements about the salted v2 commit "not broadcast yet", old deployment IDs and old test counts.
- A personal detail (a channel name) was removed from `DEPLOY_STEPS.md`. It remains in git history from PR #1.

## The fest page is read-only, and partly stale

https://build.qorechain.io/p/sealette froze at the build deadline (2 Dec 2026 23:59 UTC). Its About ends with *"The salted form has not been broadcast yet."* That was true then; the salted v2 commit was sent on 3 Dec (`A4F28EEA…`, block 11218377, verified in CI). If a juror reads only the fest page they see the older state. A draft correction for a possible jury change request is in [`docs/jury-change-request-draft.md`](jury-change-request-draft.md) (not sent). The old URL `/p/recoseal` now returns 404.

## Not claimed

- Testnet only (`qorechain-diana`). Test QOR has no value. Nothing here runs on mainnet.
- No profit, yield, token-price, value or "users will pay" claims.
- No ranking, prize or vote claims.
- A commit proves who signed which hash to which office, and when. It does not prove the letter is good, or that the sender is who they say they are off-chain.
- The browser "Commit with QoreX" path is experimental and has not been tried with the real wallet.
- The judged code is the tag `submission-2026-12-02-locked`. Everything after it (salted v2 on chain, more readers, `/use`, Sealette 2.0) was added after the deadline and is labelled that way.
