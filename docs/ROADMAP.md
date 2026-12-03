# Roadmap

Testnet only. Items 1–4 shipped on `main` on 3 Dec 2026, after the fest deadline (the judged code is tag `submission-2026-12-02-locked`).

1. **Salted commit:** in the CLI (`sha256(salt || letter)`, salt inside the envelope, v1 still verifies). Chain run: `scripts/demo.sh m3` → `evidence/m3-salted/run.txt` → `/proof`.
2. **More readers:** done. `--also` adds the candidate (or anyone) to the same envelope.
3. **Recovery recipient:** done. `--recovery` adds an institution key so a lost office key doesn't lose letters.
4. **Browser seal/open with real keys:** done for sealing (keys and cards read from chain) and opening (decrypt-only key file). Signing the commit stays in the CLI until a wallet offers QoreSign hybrid signing.
5. **Wallet signing in the browser:** `/use` has an experimental "Commit with QoreX" (QoreX documents hybrid `signAndBroadcast` from extension 0.4.x). Next: try it with the real extension on testnet, then sign recipient cards with the wallet's `signArbitrary` + QoreSeal `assembleRecipientCard`.
6. Mainnet only once the KEM registry and fees are confirmed there. No mainnet claims until then.

Not planned: an EVM `LetterCommit` contract (a SPEC non-goal; the memo commit is enough for verification).
