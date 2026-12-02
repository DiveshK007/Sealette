# Proof (testnet `qorechain-diana`)

Filled from real runs only. Raw logs: [`evidence/m1-workshop/run.txt`](evidence/m1-workshop/run.txt), [`evidence/m2-recoseal/run.txt`](evidence/m2-recoseal/run.txt).
Explorer: `https://explore.qore.network/tx/<HASH>` or `https://dashboard.qorechain.io/explorer/tx/<HASH>` (Testnet).

TODO: table filled after the live run.

## What's real

| Claim | Status |
| --- | --- |
| Client-side ML-KEM-1024 + X25519 sealing/opening | Real (QoreSeal 0.1.0, offline tests + live run) |
| Keys registered on chain | TODO after live run |
| Letter hash on chain | TODO after live run (tx memo) |
| Refusals (Eve, tamper, wrong purpose, swapped letter) | TODO after live run |
| Mainnet | Not used. Testnet only. |
