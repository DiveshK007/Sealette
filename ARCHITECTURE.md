# Architecture

```
Writer (alice, CLI)                     Chain: qorechain-diana                Office (bob, CLI)
  read office KEM key + card  <-------  GET /qorechain/pqc/v1/kem/<qor1>
  verify card (ML-DSA-87 + secp256k1)   MsgRegisterKEMKey / PQ key (office)
  seal(letter) purpose=recoseal-letter-v1
  h = sha256(letter)
  MsgSend 1 uqor -> office  ---------->  tx memo "recoseal-letter-v1:<h>"
  envelope (.qoreseal, off chain) ------------------------------------------>  open(envelope)
                                         GET /cosmos/tx/v1beta1/txs/<hash> <-- read memo, check writer->office
                                                                               sha256(plaintext) == h ? MATCH : REFUSED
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
- Code: `apps/seal/recoseal.mjs` (CLI), `apps/seal/letter.mjs` (pure helpers), `apps/seal/seal.mjs` (Workshop 3, credited).
