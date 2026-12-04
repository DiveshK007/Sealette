# Architecture

Sealette, formerly RecoSeal. The diagram's memo prefix is the frozen string `recoseal-letter-v1`.

New seals put `sha256(salt || letter)` in that memo. The salt is 32 bytes inside the envelope (`SEAL2\x02 || salt || letter`), not in the memo. The judged tx in `PROOF.md` (M2) is the older form: the memo is `sha256(letter)` and the envelope plaintext is the letter. The 3 Dec tx (M3) is the salted form. Both verify.

```
Writer (alice, CLI)                     Chain: qorechain-diana                Office (bob, CLI)
  read office KEM key + card  <-------  GET /qorechain/pqc/v1/kem/<qor1>
  verify card (ML-DSA-87 + secp256k1)   MsgRegisterKEMKey / PQ key (office)
  seal(letter) purpose=recoseal-letter-v1
  h = sha256(salt || letter)   (v1 judged tx: sha256(letter))
  MsgSend 1 uqor -> office  ---------->  tx memo "recoseal-letter-v1:<h>"
  envelope (.qoreseal, off chain) ------------------------------------------>  open(envelope)
                                         GET /cosmos/tx/v1beta1/txs/<hash> <-- read memo, check writer->office
                                                                               sha256(salt || letter) == h ? MATCH : REFUSED   (v1: sha256(letter))
```

| On chain | Off chain |
| --- | --- |
| ML-DSA-87 + ML-KEM-1024 public keys (registry) | Letter plaintext |
| Commit tx: writer, office, time (block), memo with SHA-256 | Envelope (`apps/seal/letters/*.qoreseal`) |
| | Recipient card (`apps/seal/cards/*.json`, public, signed) |
| | Record (`letters/*.json`: purpose, writer, office, envelope file, commit tx hash) |

- Purpose `recoseal-letter-v1` and `chainId` are bound into the envelope by QoreSeal: a workshop note can't be opened as a letter and vice versa.
- Commit tx is hybrid-signed (secp256k1 + ML-DSA-87) by the writer, so the hash is tied to the writer's registered PQ key.
- `open` checks the commit's `from_address` = writer and `to_address` = office from public REST, not from the local record alone.
- More readers (3 Dec): `--also` and `--recovery` add recipients to the same envelope. The commit is unchanged (writer → office); every reader opens the same bytes, so one hash covers them all.
- Website `/use` (3 Dec): the browser does the writer's read-and-seal step (keys from `/qorechain/pqc/v1/kem` and `/account`, card from `/cards/<qor1>.json`) and outputs the envelope plus a record with the hash. The QoreX wallet (`signAndBroadcast`, experimental) or `recoseal.mjs commit --yes` signs the memo tx. The office opens in the browser with a decrypt-only key file from `recoseal.mjs export-key`, and the page checks the commit tx on public REST like the CLI does.
- Code: `apps/seal/recoseal.mjs` (CLI), `apps/seal/letter.mjs` (pure helpers), `apps/seal/seal.mjs` (Workshop 3, credited), `apps/web/use.js` + `apps/web/letter.js` (browser).
- Reading the chain (4 Dec): `/ledger`, `/use` (no record) and `recoseal.mjs inbox|history|open <envelope>` list commits with the tx search (`transfer.recipient` / `message.sender`, `page`/`limit`, newest first, stop at `total`, recover from pruned history). Every read first asks the node's `node_info` and refuses unless it serves `qorechain-diana`. Only one hybrid-signed `MsgSend` with our memo counts; if a hash appears more than once, the earliest commit counts. `apps/web/rest.js` and `apps/seal/letter.mjs` implement this twice and `parity.test.mjs` keeps them identical.
- Proof that stays true: `scripts/verify-claims.mjs` re-reads every tx the repo cites and the facts in `docs/claims.json` from public REST in CI; `scripts/build-proof-table.mjs` writes the one juror table (`docs/proof-table.json`) into `JUDGE.md`, `/judges` and `/proof`.
- Lost office key: the commit stays on chain; the letter opens only with a key it was sealed to (the office's keys from its mnemonic, or a recovery key it was sealed with). Details in `docs/THREAT.md`.
