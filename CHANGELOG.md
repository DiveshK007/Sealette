# Changelog

Sealette, formerly RecoSeal. QoreChain testnet `qorechain-diana` only. The judged submission is the tag `submission-2026-12-02-locked` (section 1.0); sections 1.1 and 2.0 were added after the fest deadline.

## 2.0 — 4 Dec 2026

From "seal one letter" to letters an office can track.

- **Letter ledger** (`/ledger`): the Sealette commits an office has received, or a writer has sent, read live from QoreChain testnet (the newest transfers first; Load older reads further back). Numbered oldest first, with time, block, who committed, the commitment and a testnet explorer link. A hash that reappears in a later transaction is flagged as a copy; the earliest commit counts.
- **Status links for candidates** (`/ledger?office=…&writer=…`): "Yes — this writer committed a letter to this office at …, block …". Shows the commit, never the letter.
- **Letters owed**: an office pastes the writers it expects and sees who has committed and who has not. Stays in the browser.
- **Open with just the envelope** (`/use`): the record file is optional. The page opens the letter with your key file, computes its commitment and finds the commit on chain.
- **Readiness lines** on `/use`: before sealing, see whether each recipient has an ML-DSA-87 key and an ML-KEM-1024 key on chain, and whether its recipient card (from this site or your file) checks against them.
- **Save verified copy**: after a MATCH, download the letter with a verification footer (tx, block, who committed, office, ledger link). The salt is left out.
- **Commit with QoreX** (experimental) is now enabled only when the wallet is detected (otherwise the button stays disabled and the page points to the CLI), and after a QoreX commit the page hands you a status link to send the candidate.
- **Get started** (`/guide`, `docs/GUIDE.md`): step-by-step for offices, writers, candidates and verifiers, with exact commands and a short FAQ.
- **Security page** (`/security`): what is encrypted and how, what goes on chain, what MATCH checks, key files, the browser trust model, and what is not covered.
- **Live network policy** on `/proof`: the chain's own PQC parameters (`hybrid_signature_mode_name`, `allow_classical_fallback`, …) and the latest block, read when you open the page.
- **Home** shows the salted v2 commit with its three readers; the judged v1 run stays one click away.
- **Trusted Types** in the CSP (`require-trusted-types-for 'script'; trusted-types 'none'`), plus `Cross-Origin-Resource-Policy`, `Origin-Agent-Cluster` and DNS-prefetch-off headers.
- **CLI**: `recoseal.mjs inbox <office>`, `history <writer>`, and `open <name> <envelope.qoreseal>` (commit found by hash), with the same rules as the web.
- **Tests**: browser/CLI parity tests; the headless-Chrome suite grows from 32 to 200+ checks, with one file per feature in `apps/seal/e2e/`.
- **Fixes**: tx search stops at `total` (a page past the end made the node answer HTTP 500); same-block copies sorted the same way everywhere; the browser requires a 32-byte salt like the CLI; stale lines in `PROOF.md` and on the home page corrected.

## 1.1 — 3 Dec 2026

- Salted v2 commit on testnet with three readers: office, candidate and recovery key (`A4F28EEA…`, block 11,218,377).
- One envelope for several readers (`--also`, `--recovery`).
- `/use`: seal to real on-chain keys in the browser, open with a decrypt-only key file, recipient card upload, experimental QoreX commit.
- `recoseal.mjs commit … --yes` (shows what it will sign first) and `export-key`.
- Security review fixes: MATCH names the signer, commits must be hybrid-signed, the CLI ignores `../` in records, and more (`docs/decisions.md`).
- Browser test in CI; "New since the fest" add-on video (release `v1.1-whatsnew`).

## 1.0 — 2 Dec 2026 (judged)

- A letter sealed to one office's `qor1` with ML-KEM-1024 + X25519; a hybrid-signed hash commit on testnet (`0BC22963…`, block 11,155,919); refusals for an outsider, a flipped bit, a wrong purpose and a swapped letter.
- Site with an in-browser demo, live verification, `/proof` and `/judges`; 61-second demo video.
