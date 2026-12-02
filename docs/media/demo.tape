# RecoSeal demo video: a REAL run on testnet qorechain-diana, recorded with vhs (charmbracelet/vhs).
# Run from the repo root after scripts/demo.sh (alice and bob registered):  vhs docs/media/demo.tape
# Captions are typed as shell comments, so the video needs no separate voiceover to be understood.

Output docs/media/demo-raw.mp4
Set Shell bash
Set FontSize 24
Set Width 1920
Set Height 1080
Set Padding 40
Set Theme "Catppuccin Mocha"
Set TypingSpeed 28ms
Set WaitTimeout 120s
Set WaitPattern /\$ $/

Hide
Type "export PS1='$ ' && cd apps/seal && clear" Enter
Sleep 500ms
Show

Type "# RecoSeal: a recommendation letter only one office can open. QoreChain testnet only." Enter
Sleep 1.5s
Type "cat samples/letter.txt" Enter
Sleep 2s

Type "# The office (bob) has ML-DSA-87 + ML-KEM-1024 keys on chain:" Enter
Type "node seal.mjs lookup bob" Enter
Wait
Sleep 2.5s

Type "# The writer (alice) seals the letter on her machine and commits its SHA-256 on chain:" Enter
Type "node recoseal.mjs seal alice bob samples/letter.txt" Enter
Wait
Sleep 3s

Type "clear" Enter
Type "# The office opens it, hashes it, and checks the commit on chain:" Enter
Type "node recoseal.mjs open bob" Enter
Wait
Sleep 3s

Type "# An outsider cannot open it:" Enter
Type "node recoseal.mjs open eve" Enter
Wait
Sleep 2.5s

Type "clear" Enter
Type "# The writer tries to swap in a different letter, reusing the old commit:" Enter
Type "cat samples/swapped.txt" Enter
Type "node recoseal.mjs swap alice bob samples/swapped.txt" Enter
Wait
Type "node recoseal.mjs open bob" Enter
Wait
Sleep 3.5s

Type "# Anyone can re-check from public REST, no keys:" Enter
Type "node verify-public.mjs samples/swapped.txt" Enter
Wait
Sleep 3s
Type "# Client-side ML-KEM-1024, hybrid-signed commit, testnet only. Proof: /proof" Enter
Sleep 3s
