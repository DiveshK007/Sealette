# SPEC — Sealette

Locked 2 Dec 2026. This file is the product. A new idea that disagrees with it does not get built during the fest.

## Name

- **Public name:** Sealette (`github.com/DiveshK007/Sealette`).
- **Formerly:** RecoSeal. That word is a note, not the title.
- **Memo prefix and QoreSeal purpose (frozen):** `recoseal-letter-v1`. Do not change it. Old envelopes and the recorded tx depend on it.

## One-liner

A recommendation or internship letter sealed to one office `qor1`. Only that office can open it. A blinded public hash stops the writer swapping the text, and stops a short letter being guessed from the hash.

## Track

QoreChain Build Before Q-Day, Encrypted Apps. Testnet `qorechain-diana` only (its EVM chain ID is 9800 per QoreChain's QoreX dApp guide, `qorechain/qorechain-docs` `docs/qorex/dapp-integration.md`; Sealette itself uses no EVM). Test QOR has no value. No mainnet, profit, or token-price claims.

## Users

- Writer (alice in the demo): seals a short letter and publishes its hash.
- Office (bob): opens the envelope and checks the hash.
- Eve: an outsider. Must fail to open.
- Candidate (optional reader) and an institution recovery key (optional): extra recipients of the same envelope, added 3 Dec 2026.
- Jury: re-checks public REST with no keys (`/judges`, `/proof`, `verify-public.mjs`).

## Must-ship flow (this is the product)

1. Office registers an ML-DSA-87 signing key and an ML-KEM-1024 encryption key, and signs a recipient card. The writer checks that card against the chain before sealing.
2. Writer seals the letter on their own machine with `@qorechain/qoreseal` 0.1.0, purpose `recoseal-letter-v1`, chain id `qorechain-diana`.
3. Writer commits a hash on chain: a 1 uqor transfer writer → office, hybrid-signed (secp256k1 + ML-DSA-87), memo `recoseal-letter-v1:<64 hex>`. No contract.
   - **v2 (what `recoseal.mjs seal` does now):** memo hash is `sha256(salt || letter)` with a 32-byte random salt. The envelope plaintext is the 6-byte frame `SEAL2\x02`, then the salt, then the letter. The salt is not in the memo and not in the json record.
   - **v1 (the recorded tx only):** memo hash is `sha256(letter)`. The envelope plaintext is the letter bytes. `matchLetter` still accepts this.
4. Office opens the envelope locally. v2 recovers salt and letter and checks `sha256(salt || letter)`. v1 checks `sha256(letter)`. Match → MATCH.
5. Eve cannot open. A one-bit tamper does not open. Opening with purpose `qday-note` does not open. A swapped letter that reuses the old commit → REFUSED.

Plaintext and the `.qoreseal` envelope stay off chain.

## Added after the deadline (3 Dec 2026, on `main`)

The judged code is the tag `submission-2026-12-02-locked`. These came from the roadmap and do not change the flow above:

- **More readers:** `recoseal.mjs seal … --also <name|qor1,…> --recovery <name|qor1>`. One envelope, sealed to the office, the candidate and an institution recovery key. The commit is still writer → office. The record lists each recipient's role.
- **`/use` on the site:** the browser reads each recipient's ML-KEM-1024 key from chain, checks every card (published or brought as a file) against the chain, and seals. The page never holds a signing key: the commit goes through the QoreX wallet (experimental) or `recoseal.mjs commit <writer> <record.json> --yes`. Opening takes a decrypt-only key file from `recoseal.mjs export-key <name>` (QoreSeal seeds, not the mnemonic). A MATCH names who signed the commit and to which office.
- **Browser test in CI:** `apps/seal/e2e-web.mjs` drives the site in headless Chrome under the production CSP with the testnet API stubbed.

## Sealette 2.0 (4 Dec 2026, on `main`)

The owner asked to take the product to the next level. The flow above is unchanged (same memo, same commit, v1 still verifies). 2.0 adds read-only views and tools on top of the commits that already exist:

- **Ledger** (`/ledger`, `recoseal.mjs inbox|history`): every Sealette commit to an office or from a writer, read with the chain's tx search (`transfer.recipient` / `message.sender`). Only one hybrid-signed `MsgSend` with our memo counts. If a hash appears in more than one tx, the earliest block (then the earliest position in it) is the commit; later ones are copies.
- **Open with just the envelope** (`/use`, `recoseal.mjs open <name> <envelope>`): the record file is optional; the commit is found in the office's inbox by the letter's commitment.
- **Status links** for candidates (`/ledger?office=…&writer=…`): who committed to which office and when, never the letter.
- **Guide** (`/guide`, `docs/GUIDE.md`) and **security page** (`/security`). **Trusted Types** in the CSP.

## Non-goals

Invoices, payroll, chat, auctions, exam papers, medical referrals, KYC, abstract accounts, a new Native contract, an EVM `LetterCommit` contract, mainnet.

## Kits

Pinned to Workshop 3 `workshop-3/01-qoreseal` (copied under `apps/seal`, Apache-2.0, `apps/seal/NOTICE.md`):

- `@qorechain/qoreseal` 0.1.0
- `@qorechain/qoresign` 0.1.0

Do not bump without re-running the demo and writing a decision.

## What is already on chain

Recorded run in `evidence/`. Re-read from public REST on 2 Dec 2026 (no keys):

| Item | Value |
| --- | --- |
| Writer (alice) | `qor1eqyqrsettaa7pqtlef72wnqmkpq9mzvy0t5zfv` |
| Office (bob) | `qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d` |
| Outsider (eve) | `qor10lzrhx8x5eux8g26kdthpgz8zlua76q389n69w` |
| Commit tx | `0BC229633F85AD5432386D6BEE9DC2DB612D49E5FD1422DF7068900DCFA328E0` |
| Block | 11155919, code 0 |
| Memo | `recoseal-letter-v1:1225bf084296eda983ea02ba0ead8d320e8a0f3cd5a5ae926bd41a663f59f565` |
| Commitment version | unsalted v1. Equal to `sha256` of `apps/seal/samples/letter.txt`. Not a salted v2 commit. |
| Office KEM | `mlkem1024`, registered height 11155906 |
| Eve KEM | not registered |

Explorer links need `?network=testnet`. Without it, explore.qore.network opens mainnet. Full table: `PROOF.md`.

## Honesty

| Claim | Label |
| --- | --- |
| Client-side seal and open | Real (QoreSeal 0.1.0). CLI on testnet; browser demo on `/` uses throwaway keys and is labelled not on chain. |
| Hash commit and swapped-letter refusal | Real for unsalted v1. Commit tx above. Refusal log: `evidence/m2-recoseal/run.txt`. |
| Salted v2 | Real on testnet since 3 Dec 2026 (after the deadline): commit `A4F28EEAF8378381657FC92EC6EC494260EE58AED58696F5122E226E7A0EBBDE`, block 11218377, office + candidate + recovery key each MATCH, Eve CANNOT OPEN, swapped letter REFUSED (`evidence/m3-salted/run.txt`). The judged run is v1. |
| More readers, recovery key | Real in the CLI and the browser, unit- and browser-tested. Chain run: see the salted v2 row. |
| Ledger and status links | Real: live tx search on testnet. Copy detection covers the transactions read (one office's inbox, and in writer mode each office that writer sent to); the page says when older transactions were not read. A commit proves who signed which hash to whom and when, not that the letter is good. |
| Open with just the envelope | Real: the commitment is searched in the office's inbox; the earliest commit counts; copies are listed. |
| `/use` real-key seal and open | Real: reads keys and cards from testnet REST, seals and opens in the browser. The commit is signed by the CLI, not the page. |
| Public website host | `https://recoseal.vercel.app` = deployment `dpl_3hP1eBn7eU271jndgB8FaW51ttDo` (4 Dec 2026, Sealette 2.0). The judged state is `dpl_9xdP68DNRZvh94WkdVByN9KBRjvY` (2 Dec ~23:35 IST). Deploys are deliberate `vercel deploy --prod` only (see `docs/SUBMISSION.md`). |
| Video file | GitHub release `v1.0` asset, 61 s, titled Sealette (formerly RecoSeal) in picture and voice, re-rendered 2 Dec 2026. It shows the recorded v1 run, not the 3 Dec additions. |
| Mainnet | Not used. |

## Env

The CLI reads the process environment. It does not load a `.env` file. Names are in `.env.example`. Keys stay in `QDAY_DIR` (default `~/.config/qday-w3`). Never commit them.
