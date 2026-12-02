# Roadmap (after the fest)

Testnet today. Nothing here is live yet.

1. **Salted commit:** commit `sha256(salt || letter)` with the salt inside the envelope, so short letters can't be guessed from the public hash.
2. **Multiple recipients:** office + candidate on one letter (QoreSeal already supports multi-recipient envelopes; see the workshop `send alice,bob`).
3. **Recovery recipient:** seal a second copy to an institution recovery key so a lost office key doesn't lose letters.
4. **Browser seal/open with real keys:** wallet-held keys instead of the CLI; the site already runs QoreSeal in the browser with throwaway keys.
5. **LetterCommit contract** (EVM window) if indexed queries by office/candidate are needed; the memo commit is enough for verification.
6. Mainnet only once the KEM registry and fees are confirmed there. No mainnet claims until then.
