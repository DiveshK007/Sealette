# Judges: two-minute path (no keys needed)

1. Open [PROOF.md](PROOF.md). Click the **letter commit** tx: the memo is `recoseal-letter-v1:<sha256>`, sender = writer, receiver = office.
2. Click a **KEM registration** tx, or run `curl https://api-testnet.qore.host/qorechain/pqc/v1/kem/qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d` (office key, ML-KEM-1024).
3. Read the refusals in [`evidence/m2-recoseal/run.txt`](evidence/m2-recoseal/run.txt): Eve `CANNOT OPEN`, swapped letter `REFUSED`.
4. Offline check: `cd apps/seal && npm ci && npm test` (hash, memo, purpose binding; no network).

Code to read: `apps/seal/recoseal.mjs` (~100 lines). Testnet only; test QOR has no value.
