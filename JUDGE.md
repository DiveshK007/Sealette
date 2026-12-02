# Judges: two-minute path (no keys needed)

Links: fest page https://build.qorechain.io/p/recoseal · live site https://recoseal.vercel.app · proof https://recoseal.vercel.app/proof · video https://github.com/DiveshK007/Sealette/releases/download/v1.0/recoseal-demo-1080p.mp4

0. Fastest: open the site's `/proof` page (URL in the README): everything below is re-read live from testnet REST.
1. Open [PROOF.md](PROOF.md). Click the **letter commit** tx: the memo is `recoseal-letter-v1:<sha256>`, sender = writer, receiver = office.
2. Click a **KEM registration** tx, or run `curl https://api-testnet.qore.host/qorechain/pqc/v1/kem/qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d` (office key, ML-KEM-1024).
3. Read the refusals in [`evidence/m2-recoseal/run.txt`](evidence/m2-recoseal/run.txt): Eve `CANNOT OPEN`, swapped letter `REFUSED`.
4. Public re-check, no keys: `cd apps/seal && npm ci && node verify-public.mjs samples/letter.txt` → MATCH; `samples/swapped.txt` → REFUSED.
5. Offline check: `cd apps/seal && npm ci && npm test` (hash, memo, purpose binding; no network).

Code to read: `apps/seal/recoseal.mjs` (~100 lines). Testnet only; test QOR has no value.
