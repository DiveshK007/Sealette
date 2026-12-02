# Threat model (testnet demo)

| Threat | What stops it |
| --- | --- |
| Harvest now, decrypt later (quantum attacker records the envelope) | Hybrid ML-KEM-1024 + X25519: the envelope stays safe while either holds. |
| Stolen / broken classical key used to swap the office's encryption key | The recipient card is signed with secp256k1 **and** ML-DSA-87 and checked against the keys on chain before sealing. |
| Writer later sends a different letter ("I never wrote that") | SHA-256 of the letter is committed on chain in a hybrid-signed tx writer → office. A different letter fails the check (`swap` demo). |
| Outsider opens the letter | Only the office's ML-KEM secret key opens it (`open eve` demo). |
| Tampered envelope | AEAD: one changed bit and it doesn't open (`tamper` demo). |
| Cross-context reuse | Purpose `recoseal-letter-v1` + chainId bound in; a workshop note or a mainnet context does not open it (unit test). |
| Office key rotated | Old letters still open with the older derived key; old card is refused. |

**What RecoSeal does not hide** (same as QoreSeal): the writer and office addresses, timing, envelope size, recipient count. The commit memo reveals the hash; short, guessable letters could be brute-forced from it. Fix (stretch): commit `sha256(salt || letter)` with the salt inside the envelope.

**Not covered:** a writer who commits a letter they never send; a compromised writer machine (plaintext exists there); key loss (no recovery recipient yet).

Testnet only. Keys are throwaways in `~/.config/qday-w3/`. Nothing here claims mainnet confidentiality.
