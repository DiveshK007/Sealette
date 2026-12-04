# Draft: fest-page About correction (not sent)

**Status: draft for Divesh. Nobody has sent this.** The fest page https://build.qorechain.io/p/sealette is read-only since the build deadline (2 Dec 2026 23:59 UTC). Organisers can re-open it for finalists with a 48-hour jury change request. Use this text only if Divesh decides to ask, or if organisers ask him.

## What is stale on the page

The About section ends with: *"The salted form has not been broadcast yet."* That was true when the page froze. On 3 Dec 2026 (after the deadline) a salted commit was sent on testnet.

## Paragraph to paste (if asked)

> Correction to the Sealette About text: since the deadline, the salted form has been sent on QoreChain testnet (`qorechain-diana`). Commit tx `A4F28EEAF8378381657FC92EC6EC494260EE58AED58696F5122E226E7A0EBBDE`, block 11218377, memo `recoseal-letter-v1:0a293e91…` = `sha256(salt || letter)`, with the 32-byte salt inside the envelope (`SEAL2\x02 || salt || letter`) and not in the memo. The same envelope was sealed to three readers (office, candidate, recovery key); each opened it and matched, an outsider could not open it, and a swapped letter was refused (log: `evidence/m3-salted/run.txt`). The judged unsalted commit `0BC229633F85AD5432386D6BEE9DC2DB612D49E5FD1422DF7068900DCFA328E0` (block 11155919) still verifies: the verifier accepts both forms. Live: https://recoseal.vercel.app (`/proof` re-reads both commits). Repo: https://github.com/DiveshK007/Sealette (judged code: tag `submission-2026-12-02-locked`). Testnet only; test QOR has no value.

## Two smaller wording corrections (optional, same request)

The claim audit (T1) also found two About sentences that say slightly more than the repo shows:

- *"…/proof (every tx from the recorded run, re-read live)"* → *"…/proof (every tx of the recorded runs, with a testnet explorer link; key status and the letter commits re-read live)"*. The page lists every tx from the run logs; it re-reads the keys and the commits live, not every tx.
- *"Network features used: ML-DSA-87 + ML-KEM-1024 key registration with proof of possession, …"* → *"Network features used: ML-DSA-87 key registration with proof of possession, ML-KEM-1024 key registration in the QoreSeal encryption key registry, recipient cards, hybrid transactions."* Proof of possession applies to the ML-DSA-87 registration.

## Checked before writing

- Every on-chain value above is re-read from the public testnet REST by `scripts/verify-claims.mjs` in CI (block, memo, writer → office, 1 uqor, hybrid-signature layer). See `docs/claims.json` and the CI log of the PR that added it.
- Not claimed: anything about mainnet, value, ranking or prizes.
