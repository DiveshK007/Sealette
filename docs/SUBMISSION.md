# Fest page: copy-paste fields

Submitted: https://build.qorechain.io/p/recoseal (created 2 Dec 2026, 22:28 IST; kits and features Verified on Check again).

**Category:** Encrypted Apps · **Country:** India · **Network:** Testnet

**Name:** RecoSeal

**Tagline:** A recommendation letter only one office can open, and the writer can't swap later.

**Description**
RecoSeal seals a recommendation or internship letter to one office's `qor1` address with QoreSeal (ML-KEM-1024 + X25519, client-side). Before sealing, the writer reads the office's ML-KEM-1024 key from the QoreChain KEM registry and checks its recipient card, signed with secp256k1 and ML-DSA-87. The writer then commits the letter's SHA-256 on chain: a 1 uqor hybrid-signed transfer to the office with memo `recoseal-letter-v1:<sha256>`. The office opens the envelope locally and compares the hash with the on-chain commit. Eve can't open it, a one-bit tamper doesn't open, a wrong-purpose open is refused, and a swapped letter fails the hash check. Testnet `qorechain-diana` only; test QOR has no value.

**How it's made**
Built on the official Workshop 3 QoreSeal demo (`workshop-3/01-qoreseal`, credited, Apache-2.0) with `@qorechain/qoreseal` 0.1.0 and `@qorechain/qoresign` 0.1.0. `recoseal.mjs` (~100 lines) adds the letter flow: purpose `recoseal-letter-v1`, SHA-256 commit in a hybrid-signed tx memo, and verification against public REST. Offline tests cover the hash, the memo format, and purpose/key/chain binding. CI runs those tests plus a kit-presence check. The site (Vercel) runs the same QoreSeal library in the browser with throwaway keys, verifies any letter against the live chain, and renders /proof from the recorded run logs. Built with Claude Code (see AI_USAGE.md).

**Links:** repo https://github.com/DiveshK007/Sealette · demo URL https://recoseal.vercel.app · video https://github.com/DiveshK007/Sealette/releases/download/v1.0/recoseal-demo-1080p.mp4

**Addresses to list (all three):**
- `qor1eqyqrsettaa7pqtlef72wnqmkpq9mzvy0t5zfv` (alice, writer)
- `qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d` (bob, office)
- `qor10lzrhx8x5eux8g26kdthpgz8zlua76q389n69w` (eve, outsider)

**Ticks (only if Verified after Check again):** kits `qoreseal`, `qoresign`; features `qoreseal_registry`, `pqc_key_registration`, `hybrid_tx` (`test_tokens` if the faucet claim shows). Not `evm_window`: no window opened. Best AI-Native Build: yes (AI_USAGE.md). Quantum Campus: only if every listed member is a student.

**Cover:** `docs/media/cover.png` (1920×1080 PNG).

## Your steps, in order
1. Faucet alice (above), then run `scripts/after-faucet.sh` (live run, PROOF.md, site data, public re-check, video).
2. `docs/media/make-video.sh` → watch `docs/media/recoseal-demo-1080p.mp4` once → upload (not the old channel) → paste URL.
3. Project page: fields above, three addresses, cover, repo, demo URL, video, ticks.
4. Install the Build GitHub App from My space. Press **Check again** after the last tx.
5. 10:30 PM: Dijo stranger review. 11:00 PM: stop.
