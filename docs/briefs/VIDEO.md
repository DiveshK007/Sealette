# Video brief (60–90 s)

Rule zero: every claim below is shown in real footage from testnet. No concept shown as live.
**Final cut (61 s, motion-graphics, light "Ledger & Seal" theme matching the site; 2 Dec ~23:40 IST).** Earlier cuts: v1 terminal replay (`docs/media/v1/`), v2 dark RecoSeal-named cut (`docs/media/v2/`), v3 dark Sealette-named cut (`docs/media/v3/`). Structure: HyperFrames project in `video/` (7 scenes: hook, reveal, commit, match, refuse, proof, end card). v2 replaces the read-the-terminal shots with animation: the letter glitches into the swapped version; a seal stamps with a shockwave and the sealed packet travels to the office's qor1; the SHA-256 decodes and lands in block #11,155,919 with secp256k1 + ML-DSA-87 stamps; an "Office" cursor opens the envelope and the two hashes light green; an "Eve" cursor is locked out and the swapped letter's hash lights red; Verified badges from the fest page over a camera move on /proof. Every hash, block and badge shown is real (evidence/, explorer, fest page). The rendered v2 file and the v1 release asset still title the piece RecoSeal. Source titles now say Sealette, with "formerly RecoSeal" on the end card. Re-render before calling the published file renamed. v1 is kept in `docs/media/v1/`. Voice: ElevenLabs Brooklyn Narrator (eleven_v3). Music: Sascha Ende, ende.app, CC BY 4.0. Re-render: `cd video && npx hyperframes render`.

Alternative raw cut (unused): `docs/media/make-video.sh` records the CLI live with vhs.

| Time | Shot | Caption / claim | Backed by |
| --- | --- | --- | --- |
| 0–3 s | Cover | Sealette (formerly RecoSeal) · Encrypted Apps · testnet | cover.png and the released mp4 both say Sealette (re-rendered 2 Dec 23:03 IST) |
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
