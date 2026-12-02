# Judges: two-minute path (no keys needed)

Sealette, formerly RecoSeal. The memo prefix is still `recoseal-letter-v1`. The chain tx in this file is unsalted v1.

0. Open `/judges` and `/proof` from `apps/web` (`npx --yes serve apps/web`), or https://recoseal.vercel.app after that project is redeployed. The host returned HTTP 200 on 2 Dec 2026 and was still the previous RecoSeal page. `/proof` re-reads the commit and the key rows from testnet REST.
1. Open [PROOF.md](PROOF.md). Click the **letter commit** tx: the memo is `recoseal-letter-v1:<sha256>`, sender = writer, receiver = office.
2. Click a **KEM registration** tx, or run `curl https://api-testnet.qore.host/qorechain/pqc/v1/kem/qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d` (office key, ML-KEM-1024).
3. Read the refusals in [`evidence/m2-recoseal/run.txt`](evidence/m2-recoseal/run.txt): Eve `CANNOT OPEN`, swapped letter `REFUSED`.
4. Public re-check, no keys: `cd apps/seal && npm ci && node verify-public.mjs samples/letter.txt` → MATCH; `samples/swapped.txt` → REFUSED.
5. Offline check: `cd apps/seal && npm ci && npm test` (hash, memo, purpose binding; no network).

What is not the workshop: [DIFF_FROM_WORKSHOP.md](DIFF_FROM_WORKSHOP.md). The salted commitment is `apps/seal/letter.mjs` (`commitV2`, `matchLetter`). It is not the hash in the recorded tx.

Code to read: `apps/seal/recoseal.mjs`. Testnet only; test QOR has no value.
