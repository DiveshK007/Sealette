# Grant plan: QoreChain Association Grant (draft)

Sealette, formerly RecoSeal. Encrypted Apps track (an Advanced track). Testnet `qorechain-diana` today.

The Association Grant (official QoreChain About page) is up to **$10,000 in QOR** for Advanced tracks, paid by milestone from January 2027. **The selection process is not published yet (TODO-verify when it is).** This plan does not assume an amount, a deadline or a format beyond that. Fit it to the call when it appears.

## The problem

A recommendation letter has three parties who don't trust each other's systems. The writer wants only the receiving office to read it. The office wants proof the writer can't later swap it ("I never wrote that"). The candidate often never sees it, and a lost office key loses it. Email gives none of this, and today's encryption is exposed to harvest-now-decrypt-later.

## What already works (evidence in this repo)

| Shipped | Where to check |
| --- | --- |
| Office keys on chain: ML-DSA-87 + ML-KEM-1024, bound by a signed recipient card | `PROOF.md` M1, `/proof` live rows |
| Client-side sealing with QoreSeal 0.1.0 (ML-KEM-1024 + X25519), purpose and chain bound | `apps/seal/recoseal.mjs`, `letter.test.mjs` |
| Hash commit in a hybrid-signed (secp256k1 + ML-DSA-87) tx, writer → office | tx `0BC22963…`, block 11155919 (unsalted v1) |
| Refusals: outsider can't open, one-bit tamper, wrong purpose, swapped letter | `evidence/m2-recoseal/run.txt` (outsider, swapped letter, and wrong purpose: the `seal.mjs open bob` step, purpose `qday-note` ≠ `recoseal-letter-v1`, see `PROOF.md`); one-bit tamper: `evidence/m1-workshop/run.txt` (workshop note envelope) |
| Salted v2 commitment so a short letter can't be guessed from the memo | tx `A4F28EEA…`, block 11218377, three readers (`PROOF.md` M3) |
| One letter for the office, the candidate and a recovery key | `--also`, `--recovery`; home "Try it" |
| Browser seal to on-chain keys and open with a decrypt-only key file | https://recoseal.vercel.app/use |
| No-keys public verification | `apps/seal/verify-public.mjs`, `/judges` |
| Letter ledger: the Sealette commits an office received or a writer sent, read live, newest first (it says when older history was not read); candidate status links; letters-owed checklist | https://recoseal.vercel.app/ledger, `recoseal.mjs inbox / history` |
| Open with just the envelope (commit found on chain by hash; earliest commit wins) | `/use`, `recoseal.mjs open <name> <envelope>` |
| Get-started guide per role, public security page, Trusted Types | `/guide`, `/security`, `vercel.json` |
| Browser test under the production CSP in CI (200+ checks) and browser/CLI parity tests | `apps/seal/e2e-web.mjs`, `apps/seal/e2e/`, `parity.test.mjs`, GitHub Actions |

## Milestones

Each milestone ends with a public, checkable result: a testnet tx, a tagged release, or a live page.

**M1: complete on testnet (month 1)**
- Sign the commit from the browser with the QoreX wallet (its dApp guide, qorechain-docs `docs/qorex/dapp-integration.md`, lists hybrid `signAndBroadcast` from extension 0.3.5 and `signArbitrary` with an ML-DSA-87 half from 0.4.0), so `/use` no longer needs the CLI. Keep the CLI path.
- Outside review of the key-file handling on `/use` (internal agent reviews are done: the 3 Dec `/use` review and the 4 Dec 2.0 review round; their fixes are merged, see `docs/decisions.md`).
- Done when: a v2 commit sent from the browser through QoreX, verified on `/proof`, and a second, outside review of the key handling.

**M2: usable by a real office (months 2–3)**
- Office onboarding without the CLI (today's guide at `/guide` still uses it for keys and cards).
- Recipient cards signed in the wallet (`assembleRecipientCard` + wallet `signArbitrary`), so an office never runs the CLI.
- Batch: one writer, many letters to many offices in one sitting (the ledger already lists each commit and its status).
- Done when: a new testnet office can be set up from the browser alone, end to end, by someone outside the team.

**M3: mainnet readiness (months 3–4)**
- Run the same flow on mainnet only once the KEM registry and fees are confirmed live there. No mainnet claims before that.
- Done when: the mainnet registry check passes and the docs say exactly what is and isn't live.

## Out of scope

An EVM `LetterCommit` contract (the memo commit is enough to verify), token or price features, and storing letters on chain. Plaintext and envelopes stay off chain.

## Team

Solo builder (GitHub `DiveshK007`). AI use is logged in `AI_USAGE.md`.
