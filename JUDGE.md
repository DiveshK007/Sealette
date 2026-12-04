# Judges: two-minute path (no keys needed)

Sealette, formerly RecoSeal. The memo prefix is still `recoseal-letter-v1`. The chain tx below is unsalted v1.

Links: fest page https://build.qorechain.io/p/sealette · live site https://recoseal.vercel.app · proof https://recoseal.vercel.app/proof · judges https://recoseal.vercel.app/judges · video https://github.com/DiveshK007/Sealette/releases/download/v1.0/recoseal-demo-1080p.mp4

0. Open `/judges` and `/proof`. `/proof` re-reads the commit and the key rows from testnet REST.
1. Open [PROOF.md](PROOF.md). Click the **letter commit** tx: the memo is `recoseal-letter-v1:<sha256>`, sender = writer, receiver = office.
2. Click a **KEM registration** tx, or run `curl https://api-testnet.qore.host/qorechain/pqc/v1/kem/qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d` (office key, ML-KEM-1024).
3. Read the refusals in [`evidence/m2-recoseal/run.txt`](evidence/m2-recoseal/run.txt): Eve `CANNOT OPEN`, swapped letter `REFUSED`.
4. Public re-check, no keys: `cd apps/seal && npm ci && node verify-public.mjs samples/letter.txt` → MATCH; `samples/swapped.txt` → REFUSED.
5. Tests: `cd apps/seal && npm ci && npm test` (35 tests: hash, memo, purpose binding, CLI and browser parity; one test in `verify-public.test.mjs` reads the recorded commit from public testnet REST, the other 34 run offline).
6. Sealette 2.0 (4 Dec, after the deadline): open [/ledger](https://recoseal.vercel.app/ledger) — the letter commits the demo office received, read live from the chain, newest first — and the network's own PQC policy on [/proof#policy](https://recoseal.vercel.app/proof#policy). [/security](https://recoseal.vercel.app/security) explains what is and is not hidden.

Added after the deadline (3 Dec 2026, not part of the judged tag `submission-2026-12-02-locked`): `/use` seals to the office's real on-chain key in your browser, and **Load the recorded letter → Open as a stranger** shows `CANNOT OPEN` on the real testnet envelope. The home demo now seals one letter to the office, the candidate and a recovery key.

What is not the workshop: [DIFF_FROM_WORKSHOP.md](DIFF_FROM_WORKSHOP.md). The salted commitment is `apps/seal/letter.mjs` (`commitV2`, `matchLetter`). The judged tx above is unsalted v1; a salted v2 commit with three readers was sent on 3 Dec, after the deadline: [`A4F28EEA…`](https://explore.qore.network/tx/A4F28EEAF8378381657FC92EC6EC494260EE58AED58696F5122E226E7A0EBBDE?network=testnet), block 11,218,377 (`PROOF.md` M3, `/proof`).

Code to read: `apps/seal/recoseal.mjs`. Testnet only; test QOR has no value.
