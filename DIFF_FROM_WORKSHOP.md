# What is new past Workshop 3

Base: [qorechain/build-before-qday](https://github.com/qorechain/build-before-qday) `workshop-3/01-qoreseal` at `e8e7b93a6094ee4b5f01ad8af660d51c3e5b1d67`. Apache-2.0. Credit: `apps/seal/NOTICE.md`, `apps/seal/LICENSE-APACHE-2.0`. The kit pins are unchanged: `@qorechain/qoreseal` 0.1.0, `@qorechain/qoresign` 0.1.0.

The public name of this project is Sealette. It was formerly called RecoSeal. The workshop is still QoreSeal.

## Copied, then touched

| File | Change |
| --- | --- |
| `apps/seal/seal.mjs` | Two lines at the bottom: export the account helpers, and run the CLI only when the file is executed. Marked in the file. |
| `apps/seal/package.json` | Name, description, and scripts (`test`, `recoseal`, `verify`, `build:web`, `e2e`). Dependencies are the workshop pins. |
| `apps/seal/README.md` | The workshop readme, kept. |

`package-lock.json` is the install of those pins.

## Written for Sealette

| File | What it adds |
| --- | --- |
| `apps/seal/letter.mjs` | Frozen memo prefix `recoseal-letter-v1`. Unsalted v1 hash. Salted v2 `sha256(salt \|\| letter)` and the `SEAL2\x02` frame. `matchLetter` accepts both. |
| `apps/seal/recoseal.mjs` | Seal a letter to one office, commit the hash as a 1 uqor hybrid-signed transfer memo, open and compare, swap-and-refuse. New seals are v2. |
| `apps/seal/letter.test.mjs` | Hash vector, memo shape, purpose and key binding, salted commitment, frame round-trip, framed open. |
| `apps/seal/verify-public.mjs` | No-key re-check of the recorded tx and keys on public REST. v1 letter matches. `--salt` checks a v2 commitment. |
| `apps/seal/verify-public.test.mjs` | The public REST path against the recorded unsalted commit, plus a swapped-letter refusal. |
| `apps/seal/web-entry.mjs` | Browser bundle entry for the same QoreSeal package. |
| `apps/web/` | `/`, `/use`, `/ledger`, `/guide`, `/proof`, `/security`, `/judges`. Local salted demo labelled not on chain. Live verify of the v1 tx, and of the salted v2 tx with its published salt. `/use` seals to on-chain keys and opens with a key file; `/ledger` lists commits read live from testnet. |
| `apps/seal/contract.test.mjs` | The claimed crypto, pinned to the recorded values: v1/v2 commitments vs the real memos, the envelope frame, truncated and tampered envelopes, three readers, purpose and chain binding. |
| `apps/seal/parity.test.mjs` | The browser (`apps/web/letter.js`, `rest.js`) and the CLI (`letter.mjs`) apply the same rules: framing, memos, commit facts, earliest commit, paging, wrong network. |
| `apps/seal/cli.test.mjs` | Runs `recoseal.mjs inbox`, `history` and `open` against a local test node: copies, partial reads, office conflicts, escaped output, wrong network. |
| `apps/seal/ledger.live.test.mjs` | On the real testnet: both recorded commits are found by office and by writer, in both readers; a plain transfer is not a letter. Skipped with the reason when the API is unreachable. |
| `apps/seal/e2e/*.mjs` | One browser-test file per feature (content, identity, ledger, use, security, guide), run by `e2e-web.mjs`. |
| `scripts/verify-claims.mjs`, `docs/claims.json` | Re-reads every cited tx and the stated on-chain facts from public REST (CI). |
| `scripts/build-proof-table.mjs`, `docs/proof-table.json` | The one juror proof table, written into `JUDGE.md`, `/judges` and `/proof`; CI checks they match. |
| `apps/seal/e2e-web.mjs` | Headless-Chrome test of the site under the production CSP, testnet API stubbed. Runs in CI. |
| `scripts/build-proof.mjs` | Run logs → `PROOF.md` table and `apps/web/proof.json`. Hashes are taken from the logs. |
| `scripts/check-kits.mjs` | CI stand-in that the two kit names are in `package.json`. Not the fest checker. |
| `scripts/demo.sh` | The workshop command list, then the letter hook. |
| `evidence/` | The real diana runs. M1 is the workshop path, M2 is unsalted v1 (2 Dec, judged), M3 is salted v2 with three readers (3 Dec, after the deadline). |
| `PROOF.md`, `JUDGE.md`, `SPEC.md`, `docs/THREAT.md` | What was run, how to re-check, what the hash does and does not hide. |

## Behavior the workshop does not have

1. A named letter (writer, office) instead of a free-form note.
2. A public hash commit in a transfer memo, writer → office, prefix `recoseal-letter-v1`.
3. Refusal when a second letter is opened against that commit.
4. A salted commitment so the public hash is not the letter, with the salt only in the ciphertext. The judged chain tx (M2, 2 Dec) is unsalted v1. A salted v2 tx with three readers was sent on 3 Dec, after the deadline (M3, `A4F28EEA…`, `PROOF.md`).
5. A verifier that still accepts the unsalted recording.
6. (3 Dec) One letter to several readers with roles (office, candidate, recovery key), a `commit` step for letters sealed on the website, and a decrypt-only key export for opening in the browser.
7. (4 Dec) Tracking: the Sealette commits to an office or from a writer, read from the chain newest first, saying when older history was not read (`/ledger`, `inbox`, `history`); open with only the envelope (the commit is found by hash, the earliest counts, copies are flagged); reads refuse a node for another chain.

The workshop path (`node seal.mjs` register, send, open, Eve, tamper, rotate) is still the copied demo. Sealette does not replace it.
