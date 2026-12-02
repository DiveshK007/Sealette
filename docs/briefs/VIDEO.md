# Video brief (60–90 s)

Rule zero: every claim below is shown in real footage from testnet. No concept shown as live.
**Final cut (61 s):** HyperFrames project in `video/` (7 scenes: hook, reveal, commit, match, refuse, proof, end card). The release asset `recoseal-demo-1080p.mp4` on tag `v1.0` responded HTTP 200 on 2 Dec 2026. Terminal scenes replay lines copied verbatim from `evidence/m2-recoseal/run.txt` and say so on screen. `video/assets/img/proof-page.png` is a capture of `/proof` with the commit memo and live key rows. The capture's host was recorded as https://recoseal.vercel.app/proof; that URL returned HTTP 404 when re-checked on 2 Dec 2026, so the form demo URL is not that host until someone redeploys. Voice: ElevenLabs Brooklyn Narrator (eleven_v3). Music: Sascha Ende, ende.app, CC BY 4.0. Re-render: `cd video && npx hyperframes render`.

Alternative raw cut (unused): `docs/media/make-video.sh` records the CLI live with vhs.

| Time | Shot | Caption / claim | Backed by |
| --- | --- | --- | --- |
| 0–3 s | Cover | Sealette (formerly RecoSeal) · Encrypted Apps · testnet | cover.png in this tree says Sealette; the released mp4 still says RecoSeal |
| 3–10 s | `cat samples/letter.txt` | A letter only one office can open | sample file |
| 10–20 s | `node seal.mjs lookup bob` | Office has ML-KEM-1024 key on chain, card valid | KEM registry REST |
| 20–35 s | `recoseal.mjs seal alice bob …` | Sealed client-side; SHA-256 committed on chain | commit tx (explorer link printed) |
| 35–45 s | `recoseal.mjs open bob` | Office opens; hash MATCH | commit memo read from REST |
| 45–52 s | `recoseal.mjs open eve` | Outsider: CANNOT OPEN | QoreSeal |
| 52–70 s | `swap` + `open bob` | Swapped letter: REFUSED | hash ≠ memo |
| 70–80 s | `verify-public.mjs samples/swapped.txt` | Anyone can re-check with no keys | public REST |
| 80–83 s | Cover | Testnet only. Proof at /proof | — |

Checklist: no mnemonics or `~/.config/qday-w3` on screen (vhs shows only the terminal; `seal.mjs` never prints secrets) · watch once before upload · host: a new YouTube account, Drive, Loom, Vimeo or a GitHub release (TODO-verify the form accepts it).

Optional go-big: add a voiceover (ElevenLabs) over the same timings; lines in the Caption column.
