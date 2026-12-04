# Roadmap

Testnet only. The judged code is tag `submission-2026-12-02-locked`. Item 1's code is in that tag; its first testnet commit was sent on 3 Dec 2026, after the fest deadline. Items 2–4 shipped on `main` on 3 Dec 2026, also after the deadline.

1. **Salted commit:** done. On testnet since 3 Dec (tx `A4F28EEA…`, three readers); v1 still verifies.
2. **More readers:** done. `--also` adds the candidate (or anyone) to the same envelope.
3. **Recovery recipient:** done. `--recovery` adds an institution key so a lost office key doesn't lose letters.
4. **Browser seal/open with real keys:** done for sealing (keys and cards read from chain) and opening (decrypt-only key file). The page never signs: the CLI signs the commit, or the QoreX wallet does (experimental, item 5).
5. **Wallet signing in the browser:** `/use` has an experimental "Commit with QoreX" (QoreX's dApp guide lists hybrid `signAndBroadcast` from extension 0.3.5 and `signArbitrary` from 0.4.0). Next: try it with the real extension on testnet, then sign recipient cards with the wallet's `signArbitrary` + QoreSeal `assembleRecipientCard`.
6. **Letter tracking:** done (4 Dec). `/ledger` and `recoseal.mjs inbox / history` list the commits to an office or from a writer that the public nodes return, and say when a read was partial (older transfers not read, or pruned blocks); candidates get status links.
7. **Open with just the envelope:** done (4 Dec). The commit is found on chain by the letter's commitment.
8. Mainnet only once the KEM registry and fees are confirmed there. No mainnet claims until then.

Not planned: an EVM `LetterCommit` contract (a SPEC non-goal; the memo commit is enough for verification).
