# Decisions

Format: date — decision — why — who.

- 2026-12-02 — Product: RecoSeal (Encrypted Apps). Base: official Workshop 3 `01-qoreseal`, copied to `apps/seal`. — Credited, known-good path first. — Divesh
- 2026-12-02 — Purpose string frozen: `recoseal-letter-v1`. Hash frozen: SHA-256 of the exact plaintext bytes, lowercase hex. — QoreSeal binds purpose + chainId; a letter can't be opened as a workshop note or vice versa. — Divesh
- 2026-12-02 — On-chain commit = 1 uqor `MsgSend` writer → office, hybrid-signed (secp256k1 + ML-DSA-87), memo `recoseal-letter-v1:<sha256>`. No LetterCommit contract. — 8:00 PM gate missed (repo started 8:40 PM IST); a memo commit is public, timestamped, tied to writer and office, and needs no EVM window or deploy. Contract is stretch. — Divesh
- 2026-12-02 — `seal.mjs` gets a 2-line change: exports helpers, CLI runs only when executed directly. — `recoseal.mjs` reuses accounts/signing instead of duplicating ~60 lines. — Divesh
- 2026-12-02 — Roles in the demo: alice = writer, bob = office, eve = outsider. — Reuses the workshop accounts; one faucet claim. — Divesh
- 2026-12-02 — GitHub entry name Sealette; demo name stays RecoSeal; purpose string unchanged. — Cover, video, and the commit memo already say RecoSeal. — Divesh (agent pass)
- 2026-12-02 — Proof-table result `REFUSED` matches only the CLI lines `REFUSED` and `CANNOT OPEN`. — `rotate` succeeded on chain; the log's "old card is now refused" is the workshop check, not a failed tx. — Divesh (agent pass)
- 2026-12-02 — Do not list `recoseal.vercel.app` as the demo URL. — HTTP 404 on 2 Dec 2026. Redeploy, then paste the URL that loads. — Divesh (agent pass)
- 2026-12-02 — Public name is Sealette. RecoSeal is only "formerly". Memo prefix stays `recoseal-letter-v1`. — Supersedes the "demo name stays RecoSeal" line above. The released mp4 and the live Vercel page still say RecoSeal until Divesh redeploys and re-renders. — Divesh (agent pass)
- 2026-12-02 — v2 commitment is `sha256(salt || letter)`, salt 32 bytes, frame `SEAL2\x02 || salt || letter` inside the envelope. v1 `sha256(letter)` still verifies. — A public hash of a short letter is guessable. The recorded tx `0BC22963…` is v1 and is not re-labelled as salted. — Divesh (agent pass)
- 2026-12-02 — `https://recoseal.vercel.app` returned HTTP 200 later the same day and still serves the old page. Keep the hostname. Redeploy onto that project. — Corrects the 404 note above. — Divesh (agent pass)
- 2026-12-02 — Explorer links use `https://explore.qore.network/tx/<HASH>?network=testnet`. — Without the parameter the explorer opens Mainnet and shows "Transaction not found". — Divesh (found by agent)
- 2026-12-02 — Vercel is connected to the GitHub repo; root `vercel.json` serves `apps/web` with `outputDirectory`, so every push to `main` deploys the site. — Git deploys from the repo root were returning 404. — Divesh
- 2026-12-02 — Site hardening: strict CSP (self + the two testnet REST nodes), frame-deny, nosniff, referrer/permissions policies; REST calls fall back to `api-testnet-2` with an 8 s timeout. — Production defaults; the second node is listed in the official FAQ. — Divesh
- 2026-12-02 — Fest registration wallet = alice (`qor1eqyq…t5zfv`), proved with a self-transfer memo `bbqd-link:…` (tx `B767A7A1…`). — Alice already holds the project's keys; no separate QoreX wallet was available in this browser. — Divesh
- 2026-12-02 — Demo video v2 is a motion-graphics cut (HyperFrames) instead of terminal replays; every on-screen hash, block and badge is copied from `evidence/`, the explorer, or the fest page. — "More animated, not like reading a script." — Divesh
- 2026-12-02 — Lock-in (~23:05 IST): production redeployed from this tree (`dpl_3eiQpo9t8a9uDeoSKajGZMp2K9eo`), video re-rendered with Sealette name and two regenerated voice lines (same URL), git-triggered deploys off during judging, tag `submission-2026-12-02`. — Finish the rename everywhere and freeze what judges see. — Divesh
- 2026-12-02 — Fest project renamed to Sealette (~23:05 IST); its page moved to https://build.qorechain.io/p/sealette and /p/recoseal now 404s. Docs updated. — Matches the repo rename. — Divesh
- 2026-12-02 — Frontend redesigned ("Ledger & Seal": paper/ink/vermilion, Space Grotesk + Inter + JetBrains Mono, self-hosted fonts) from a Claude Design canvas; same script hooks, same CSP (no inline styles, no third-party hosts). — Requested full redesign with Claude Design. — Divesh
- 2026-12-02 — Cover and video re-themed to the site's "Ledger & Seal" look (light paper, ink, vermilion; Space Grotesk/Inter/JetBrains Mono); proof shot re-captured from the redesigned /proof. Voice and music unchanged. — One visual identity across site, cover and video. — Divesh
