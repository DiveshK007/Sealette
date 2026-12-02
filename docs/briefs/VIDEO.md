# Video brief (60–90 s)

Rule zero: every claim below is shown in real footage from testnet. No concept shown as live.
**Final cut v2 (61 s, motion-graphics):** HyperFrames project in `video/` (7 scenes: hook, reveal, commit, match, refuse, proof, end card). v2 replaces the read-the-terminal shots with animation: the letter glitches into the swapped version; a seal stamps with a shockwave and the sealed packet travels to the office's qor1; the SHA-256 decodes and lands in block #11,155,919 with secp256k1 + ML-DSA-87 stamps; an "Office" cursor opens the envelope and the two hashes light green; an "Eve" cursor is locked out and the swapped letter's hash lights red; Verified badges from the fest page over a camera move on /proof. Every hash, block and badge shown is real (evidence/, explorer, fest page). v1 (terminal replay cut) is kept in `docs/media/v1/`, rendered to `docs/media/recoseal-demo-1080p.mp4`. Terminal scenes replay lines copied verbatim from `evidence/m2-recoseal/run.txt` and say so on screen; the explorer and `/proof` shots are real captures of the testnet explorer (`?network=testnet`) and https://recoseal.vercel.app/proof. Voice: ElevenLabs Brooklyn Narrator (eleven_v3). Music: Sascha Ende, ende.app, CC BY 4.0. Re-render: `cd video && npx hyperframes render`.

Alternative raw cut (unused): `docs/media/make-video.sh` records the CLI live with vhs.

| Time | Shot | Caption / claim | Backed by |
| --- | --- | --- | --- |
| 0–3 s | Cover | RecoSeal · Encrypted Apps · testnet | — |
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
