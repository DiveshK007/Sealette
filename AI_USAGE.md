# AI usage

Tools: **Claude Code** (Claude Opus 5.5), in the terminal, 2–4 Dec 2026; a Cursor cloud agent (Grok) on 2 Dec (see the log).

| What | Who |
| --- | --- |
| Product idea, scope, non-goals, milestone plan, hard rules | Divesh (written brief before any code) |
| Copying and crediting Workshop 3; reading `seal.mjs` and the QoreSeal type definitions | Claude Code |
| `recoseal.mjs`, `letter.mjs`, tests, CI, `scripts/demo.sh`, doc drafts | Claude Code, reviewed by Divesh |
| On-chain commit design (memo instead of a contract) | Claude Code proposed; Divesh accepted (time) |
| Site (`apps/web`), cover, video pipeline, submission text | Claude Code, reviewed by Divesh |
| Running the testnet demo, faucet, video upload | Divesh |
| Fest registration and project page (filled in Divesh's browser with his go-ahead; he did the X post, GitHub passkey, Terms/age confirmation and final review) | Claude Code, reviewed by Divesh |

Log
- 20:40 IST — repo empty, gate missed; agent copied workshop, wrote hook + offline tests (3 pass).
- 20:45–21:15 IST — agent added verify-public script, proof builder (logs → PROOF.md + site data, with a parser test), static site (browser QoreSeal demo, live chain verify, /proof), cover render, vhs video pipeline, submission sheet. Divesh asked for maximum build-out; Divesh does faucet, page, upload.
- 21:47–22:25 IST — live testnet run (all steps passed; commit tx 0BC22963… block 11155919); PROOF.md generated from logs; site deployed to Vercel; found that explorer links open Mainnet by default and fixed them with `?network=testnet`; 61 s demo video built with HyperFrames (Claude Code + hyperframes skills), voiceover ElevenLabs (Brooklyn Narrator, eleven_v3, each line checked with whisper), music and sfx from the /brag skill's bundled assets.
- Every on-chain value in the video is copied from `evidence/`; terminal shots are labelled as replays of the recorded run.
- 22:20–22:55 IST — agent drove the fest registration (details, QoreX proof from alice) and project page in the user's browser with the user's go-ahead (the user did the X post and GitHub passkey); hardened the site (CSP, REST fallback, 404, meta), fixed a Vercel root-directory 404, rebuilt the video as a motion-graphics cut (v2), Lighthouse: home 100/100/100/100 (unverified: the report was not saved).
- Human-only steps kept with Divesh: faucet sign-in, X post, GitHub passkey, Terms/age confirmation, final review.

Every tx hash in this repo is in `PROOF.md`; all but the fest registration tx `B767A7A1…` (made in the browser) come from the run logs in `evidence/`. On-chain facts that are not a tx (key heights, Eve having no key, the PQC policy) are listed in `docs/claims.json`, and CI re-reads them from public REST (`scripts/verify-claims.mjs`).

- 2 Dec 2026, later pass — Cursor cloud agent (Grok) compared the tree with the Encrypted Apps brief. It re-read the commit tx and the three KEM records from `api-testnet.qore.host`, confirmed the letter file hash, and found `recoseal.vercel.app` returning HTTP 404 at that moment (a later check the same day returned HTTP 200 with the old page). It added `SPEC.md`, `/judges`, `.env.example`, and `DEPLOY_STEPS.md`, and stopped labelling the rotation tx as a failed step. It did not run a new faucet claim or a new deploy.
- 2 Dec 2026, comparison pass — the same agent renamed public copy to Sealette (RecoSeal only as "formerly"), kept the memo prefix, and added a salted v2 commitment that still verifies the unsalted recording. It did not broadcast a salted tx. Repo description and topics were left as commands in `DEPLOY_STEPS.md`.
- 3 Dec 2026 — Claude Code (Opus 5.5), after the deadline, at Divesh's request to ship the roadmap now: `--also`/`--recovery` recipients, `commit` and `export-key` commands, the `/use` page (browser seal to on-chain keys, open with a decrypt-only key file), a salted v2 run script (`scripts/demo.sh m3`), the dependency-free headless-Chrome test `apps/seal/e2e-web.mjs` in CI, and these docs. The judged tag was not moved.
- 4 Dec 2026, overnight — Claude Code (Opus 5.5) at Divesh's request to take the product to the next level while he slept. Ran as workflows: four audits and a planning panel (most agents failed on a network outage; the product audit survived and set the direction), then six features built in parallel by separate agents on disjoint files (ledger, /use 2.0, content pass, security, CLI parity, guide), each checked by an independent reviewer and fixed, then a six-lens adversarial review where every finding had to survive two refuting skeptics. The lead (main session) wrote the shared tx-search helpers and test harness, fixed cross-cutting bugs, unified navigation, ran the full suite and checked the live chain. Every chain value shown is read live or copied from evidence/.
- 4 Dec 2026, afternoon — Claude Code (Opus 5.5) worked Divesh's issues-as-tasks plan (`claude-code-sealette-prompt.md`): opened issues T1–T10 (#2–#11) and one PR per task, stacked for review. T1 listed 853 factual sentences across the repo, the site and the fest About with six reader agents; each flagged sentence faced two skeptic agents, and the 96 that held were corrected; on-chain facts are now re-read from testnet in CI (`scripts/verify-claims.mjs`). T2–T7 added the one juror proof table, the fresh-clone fixes, the wrong-network guard and live search test, the `/use` explainer, the crypto contract tests and these docs. T9/T10 are drafts. What the agent did not do: merge, deploy, edit the fest page, post, vote, contact anyone, or send transactions. Divesh merges and redeploys.
