# Sealette — rules for coding agents

Formerly RecoSeal. QoreChain Build Before Q-Day, **Encrypted Apps**. A letter sealed to one office `qor1`. New commits are `sha256(salt || letter)` with the salt inside the envelope. The recorded tx is unsalted `sha256(letter)` and must keep verifying.

- Testnet `qorechain-diana` only (EVM chain ID 9800). No mainnet, profit or token-price claims.
- Kits pinned to the Workshop 3 versions: `@qorechain/qoreseal` 0.1.0, `@qorechain/qoresign` 0.1.0. Do not bump without re-running the demo.
- Encryption and decryption are client-side only. Plaintext and envelopes never go on chain; only the hash (tx memo).
- Memo prefix and purpose `recoseal-letter-v1` stay frozen. v2 is `sha256(salt || letter)` with a 32-byte salt and frame `SEAL2\x02` (`docs/decisions.md`). Do not drop v1 verification.
- No secrets in git: no `.env`, mnemonics, `~/.config/qday-w3` contents, or keys in screenshots.
- Do not invent addresses, tx hashes, package names or URLs. Unknown → `TODO-verify`.
- Refusals are real CLI outputs saved in `evidence/`, never mocked in a UI.
- Credit Workshop 3 (`apps/seal/NOTICE.md`). Tick only kits/features that are real.
- `SPEC.md` locks the product. If a new idea disagrees with it, follow SPEC and log a decision. No abstract accounts, no new product ideas.
- `main` must pass `npm test` in `apps/seal`. Log decisions in `docs/decisions.md`.
