# Video brief (60–90 s)

Rule zero: every claim below is shown in real footage from testnet. No concept shown as live.
**Final cut (61 s, motion-graphics, light "Ledger & Seal" theme matching the site; uploaded to release `v1.0` 2 Dec ~23:33 IST).** Earlier cuts: v1 terminal replay (`docs/media/v1/`), v2 dark RecoSeal-named cut (`docs/media/v2/`), v3 dark Sealette-named cut (`docs/media/v3/`). Structure: HyperFrames project in `video/` (7 scenes: hook, reveal, commit, match, refuse, proof, end card). v2 replaces the read-the-terminal shots with animation: the letter glitches into the swapped version; a seal stamps with a shockwave and the sealed packet travels to the office's qor1; the SHA-256 decodes and lands in block #11,155,919 with secp256k1 + ML-DSA-87 stamps; an "Office" cursor opens the envelope and the two hashes light green; an "Eve" cursor is locked out and the swapped letter's hash lights red; Verified badges from the fest page over a camera move on /proof. Every hash, block and badge shown is real (evidence/, explorer, fest page). The v2 file in `docs/media/v2/` still titles the piece RecoSeal. The final cut and the `v1.0` release asset (`recoseal-demo-1080p.mp4`, SHA-256 `608efc…`) say Sealette, with "formerly RecoSeal" on the end card. v1 is kept in `docs/media/v1/`. Voice: ElevenLabs Brooklyn Narrator (eleven_v3). Music: Sascha Ende, ende.app, CC BY 4.0. Re-render: `cd video && npx hyperframes render`.

Alternative raw cut (unused): `docs/media/make-video.sh` records the CLI live with vhs (`docs/media/demo.tape`).

The table below is that cut's original 83 s shot plan (2 Dec), kept for history. No rendered cut uses these timings: every cut of the main demo (v1 terminal replay, v2, v3 and the final) is 61 s; the 3 Dec add-on in `docs/media/whatsnew/` is 25.2 s, and the final cut is the 7 motion-graphics scenes above (Eve's CANNOT OPEN is in `refuse`, 33.8–42.2 s).

| Time | Shot | Caption / claim | Backed by |
| --- | --- | --- | --- |
| 0–3 s | Cover | Sealette (formerly RecoSeal) · Encrypted Apps · testnet | cover.png and the released mp4 both say Sealette (first Sealette render 2 Dec 23:03 IST; both then re-themed to the light final cut above, commits c30ebed and 7f7fdd2) |
| 3–10 s | `cat samples/letter.txt` | A letter only one office can open | sample file |
| 10–20 s | `node seal.mjs lookup bob` | Office has ML-KEM-1024 key on chain, card valid | KEM registry REST |
| 20–35 s | `recoseal.mjs seal alice bob …` | Sealed client-side; SHA-256 committed on chain | commit tx (explorer link printed) |
| 35–45 s | `recoseal.mjs open bob` | Office opens; hash MATCH | commit memo read from REST |
| 45–52 s | `recoseal.mjs open eve` | Outsider: CANNOT OPEN | QoreSeal |
| 52–70 s | `swap` + `open bob` | Swapped letter: REFUSED | hash ≠ memo |
| 70–80 s | `verify-public.mjs samples/swapped.txt` | Anyone can re-check with no keys | public REST |
| 80–83 s | Cover | Testnet only. Proof at /proof | — |

Checklist: no mnemonics or `~/.config/qday-w3` on screen (vhs shows only the terminal; `seal.mjs` never prints secrets) · watch once before upload · host: a GitHub release (used), Drive, Loom, Vimeo or a GitHub release (TODO-verify the form accepts it).

Optional go-big: add a voiceover (ElevenLabs) over the original plan's timings; lines in the Caption column.

## Add-on: "New since the fest" (3 Dec 2026)

A separate 25 s piece (`video-whatsnew/`, plus a 1080×1920 cut in `video-whatsnew/vertical/` that shares its scenes). It is not the judged video and does not replace the `v1.0` asset. Release: `v1.1-whatsnew`.

| Time | Scene | What is on screen | Source |
| --- | --- | --- | --- |
| 0–2.4 s | Title | New since the fest: more readers, /use with real keys | — |
| 2.4–11.5 s | Several readers | Live home "Try it": office, candidate and recovery key each MATCH; Eve CANNOT OPEN. Labelled "throwaway keys · not on chain" | Headless Chrome clicks on recoseal.vercel.app, 3 Dec 09:13 UTC (`video-whatsnew/assets/cap/captured.json`) |
| 11.5–17.9 s | Real keys | The /use page, labelled "shown, not run": the browser seals to the office key read from chain; the CLI signs the commit | Same capture session (before the QoreX button shipped) |
| 17.9–21.3 s | Stranger | The recorded testnet letter (commit `0BC22963…`, block 11,155,919, unsalted v1) opened with a fresh key: CANNOT OPEN | Live /use; values from `apps/web/proof.json` |
| 21.3–25.2 s | End card | recoseal.vercel.app/use · Testnet only · music and voice credits | — |

Voice: ElevenLabs Brooklyn Narrator (eleven_v3), four lines, checked with Whisper. Music: Sascha Ende, ende.app, CC BY 4.0. Both cuts −14.4 LUFS. `hyperframes check` passed on both cuts on 3 Dec. In the vertical's last check (23:03 IST) nothing sat outside the TikTok / Reels / Shorts safe areas, and two craft warnings were left: the end card's credit line is on screen 3.4 s, and the `recoseal.vercel.app/use` bar text is 24 px, under the 28 px phone floor. The check reports stay local (`.hyperframes/` is git-ignored). Render: `cd video-whatsnew && npx hyperframes render` and `cd video-whatsnew/vertical && npx hyperframes render --include-outside-files` (its scenes are a symlink to `../compositions`).

## Sealette 2.0 film (in progress, 4 Dec 2026)

`video-2/`: six scenes, 56.7 s (title, seal on /use, ledger, open with just the envelope, security, end card), voice already generated (ElevenLabs Brooklyn Narrator, six lines in `video-2/assets/vo/`), music bed at 0.12, `hyperframes check` clean. Scenes read every on-screen value from live captures (`assets/cap/cap.js`, generated by `capture.mjs`), so nothing is typed in by hand.

Not rendered yet: the captures need the live QoreChain API, and the network used on 4 Dec intercepted TLS to `api-testnet*.qore.host` (Fortinet certificate), so chain reads failed. The failed captures are not committed (`video-2/assets/cap/` is ignored). To finish on a network that reaches the API:

```sh
cd video-2
node capture.mjs /tmp/sealette-cap-profile        # exits 0 only if every live state is correct (Chrome; sandbox off)
npx hyperframes check && npx hyperframes render --quality delivery
ffmpeg -i renders/<file>.mp4 -c:v copy -af loudnorm=I=-14:TP=-1.5:LRA=11 -c:a aac -b:a 192k -movflags +faststart ../docs/media/sealette-2/sealette-2-1080p.mp4
```

Then look at a contact sheet (ledger table framing and the CLI terminal card are unchecked with real data) before publishing.
