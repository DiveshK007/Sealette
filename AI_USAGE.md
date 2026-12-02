# AI usage

Tool: **Claude Code** (Claude Opus 5.5), in the terminal, on 2 Dec 2026.

| What | Who |
| --- | --- |
| Product idea, scope, non-goals, milestone plan, hard rules | Divesh (written brief before any code) |
| Copying and crediting Workshop 3; reading `seal.mjs` and the QoreSeal type definitions | Claude Code |
| `recoseal.mjs`, `letter.mjs`, tests, CI, `scripts/demo.sh`, doc drafts | Claude Code, reviewed by Divesh |
| On-chain commit design (memo instead of a contract) | Claude Code proposed; Divesh accepted (time) |
| Site (`apps/web`), cover, video pipeline, submission text | Claude Code, reviewed by Divesh |
| Running the testnet demo, faucet, project page, video upload | Divesh |

Log
- 20:40 IST — repo empty, gate missed; agent copied workshop, wrote hook + offline tests (3 pass).
- 20:45–21:15 IST — agent added verify-public script, proof builder (logs → PROOF.md + site data, with a parser test), static site (browser QoreSeal demo, live chain verify, /proof), cover render, vhs video pipeline, submission sheet. Divesh asked for maximum build-out; Divesh does faucet, page, upload.
- TODO — live run results, review notes.

Every on-chain claim in this repo is backed by a tx hash in `PROOF.md`, from a real run.
