# Video brief (60–90 s)

Rule zero: every claim below is shown in real footage from testnet. No concept shown as live.
Recorded with `docs/media/make-video.sh` (vhs runs `docs/media/demo.tape` against `qorechain-diana`, then the cover is added as title/end card). Captions are typed in the terminal as comments.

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
