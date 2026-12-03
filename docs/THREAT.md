# Threat model (testnet demo)

Sealette, formerly RecoSeal. Testnet `qorechain-diana` only.

| Threat | What stops it |
| --- | --- |
| Harvest now, decrypt later (quantum attacker records the envelope) | Hybrid ML-KEM-1024 + X25519: the envelope stays safe while either holds. |
| Stolen / broken classical key used to swap the office's encryption key | The recipient card is signed with secp256k1 **and** ML-DSA-87 and checked against the keys on chain before sealing. |
| Writer later sends a different letter ("I never wrote that") | A commitment is in a hybrid-signed tx writer → office. A different letter fails the check (`swap` demo, recorded on the unsalted v1 tx). |
| Outsider opens the letter | Only the office's ML-KEM secret key opens it (`open eve` demo). |
| Tampered envelope | AEAD: one changed bit and it doesn't open (`tamper` demo). |
| Cross-context reuse | Purpose `recoseal-letter-v1` + chainId bound in; a workshop note or a mainnet context does not open it (unit test). |
| Office key rotated | Old letters still open with the older derived key; old card is refused. |
| Office loses its key | Optional recovery recipient (`--recovery`): an institution key sealed into the same envelope. Whoever holds it can read the letter, by design. |
| Stolen `/use` open-key file | It holds QoreSeal seeds only: the thief can read letters sealed to that account, but cannot sign, move funds or register keys. Keep it as secret as the mnemonic for reading; rotate (`seal.mjs rotate`) if lost. |
| A web page that reads your key file | `/use` reads it with the File API, in the tab. The CSP allows network calls only to this site and the two testnet REST nodes. Trust in the page is trust in whoever deploys it: for real letters, open with the CLI. |
| Short or guessable letter recovered from the public memo | **v2, in the CLI, not yet a chain tx.** The memo is `sha256(salt \|\| letter)` with 32 random bytes of salt. The salt is inside the sealed payload (`SEAL2\x02` \|\| salt \|\| letter). Someone who sees only the memo cannot test candidate letters. The office learns the salt by opening. Publishing that salt (for example by committing the `open` log) removes the blinding for that letter. |
| Same guess against the recorded commit | **Not stopped.** Tx `0BC22963…` is unsalted v1: the memo is `sha256(letter)`. A short letter can be brute-forced from it. The verifier still accepts that format so the recorded evidence keeps working. |

**What Sealette does not hide** (same as QoreSeal): the writer and office addresses, timing, envelope size, recipient count. The commit memo reveals a hash. For v1 that hash is the letter. For v2 it is the blinded commitment, and it still reveals that a commit happened.

**Not covered:** a writer who commits a letter they never send; a compromised writer machine (plaintext and salt exist there); key loss without a recovery recipient; a letter whose bytes happen to start with the 6-byte frame magic (the parser would treat it as v2). Readers added with `--also` all see the same letter, and the envelope shows how many recipients it has.

Testnet only. Keys are throwaways in `~/.config/qday-w3/`. Nothing here claims mainnet confidentiality. Nothing here claims a salted commit has been broadcast.
