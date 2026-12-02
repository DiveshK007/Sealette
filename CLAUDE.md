# RecoSeal — rules for coding agents

QoreChain Build Before Q-Day, **Encrypted Apps**. A letter sealed to one office `qor1`; its SHA-256 is committed on chain so a swapped letter is refused.

- Testnet `qorechain-diana` only (EVM chain ID 9800). No mainnet, profit or token-price claims.
- Kits pinned to the Workshop 3 versions: `@qorechain/qoreseal` 0.1.0, `@qorechain/qoresign` 0.1.0. Do not bump without re-running the demo.
- Encryption and decryption are client-side only. Plaintext and envelopes never go on chain; only the hash (tx memo).
- Purpose string `recoseal-letter-v1` and SHA-256 are frozen (`docs/decisions.md`). Changing them needs a decision entry.
- No secrets in git: no `.env`, mnemonics, `~/.config/qday-w3` contents, or keys in screenshots.
- Do not invent addresses, tx hashes, package names or URLs. Unknown → `TODO-verify`.
- Refusals are real CLI outputs saved in `evidence/`, never mocked in a UI.
- Credit Workshop 3 (`apps/seal/NOTICE.md`). Tick only kits/features that are real.
- `main` must pass `npm test` in `apps/seal`. Log decisions in `docs/decisions.md`. No abstract accounts, no new product ideas.
