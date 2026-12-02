# Decisions

Format: date — decision — why — who.

- 2026-12-02 — Product: RecoSeal (Encrypted Apps). Base: official Workshop 3 `01-qoreseal`, copied to `apps/seal`. — Credited, known-good path first. — Divesh
- 2026-12-02 — Purpose string frozen: `recoseal-letter-v1`. Hash frozen: SHA-256 of the exact plaintext bytes, lowercase hex. — QoreSeal binds purpose + chainId; a letter can't be opened as a workshop note or vice versa. — Divesh
- 2026-12-02 — On-chain commit = 1 uqor `MsgSend` writer → office, hybrid-signed (secp256k1 + ML-DSA-87), memo `recoseal-letter-v1:<sha256>`. No LetterCommit contract. — 8:00 PM gate missed (repo started 8:40 PM IST); a memo commit is public, timestamped, tied to writer and office, and needs no EVM window or deploy. Contract is stretch. — Divesh
- 2026-12-02 — `seal.mjs` gets a 2-line change: exports helpers, CLI runs only when executed directly. — `recoseal.mjs` reuses accounts/signing instead of duplicating ~60 lines. — Divesh
- 2026-12-02 — Roles in the demo: alice = writer, bob = office, eve = outsider. — Reuses the workshop accounts; one faucet claim. — Divesh
- 2026-12-02 — Explorer links use `https://explore.qore.network/tx/<HASH>?network=testnet`. — Without the parameter the explorer opens Mainnet and shows "Transaction not found". — Divesh (found by agent)
- 2026-12-02 — Vercel is connected to the GitHub repo; root `vercel.json` serves `apps/web` with `outputDirectory`, so every push to `main` deploys the site. — Git deploys from the repo root were returning 404. — Divesh
- 2026-12-02 — Site hardening: strict CSP (self + the two testnet REST nodes), frame-deny, nosniff, referrer/permissions policies; REST calls fall back to `api-testnet-2` with an 8 s timeout. — Production defaults; the second node is listed in the official FAQ. — Divesh
- 2026-12-02 — Fest registration wallet = alice (`qor1eqyq…t5zfv`), proved with a self-transfer memo `bbqd-link:…` (tx `B767A7A1…`). — Alice already holds the project's keys; no separate QoreX wallet was available in this browser. — Divesh
- 2026-12-02 — Demo video v2 is a motion-graphics cut (HyperFrames) instead of terminal replays; every on-screen hash, block and badge is copied from `evidence/`, the explorer, or the fest page. — "More animated, not like reading a script." — Divesh
