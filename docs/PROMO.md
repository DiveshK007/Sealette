# X drafts (not posted: Divesh approves each one)

Rules: real links only, testnet only, no profit or token-price claims, `#BuildBeforeQDay`. People's Choice voting is 6–15 Dec 2026 on QoreX mainnet; the team cannot vote for its own project, so never ask teammates to vote for Sealette.

## 1. Launch (after the page locks, 3 Dec)

> Built Sealette (formerly RecoSeal) for @QoreChain's Build Before Q-Day 🔏
>
> A recommendation letter sealed to one office's address with post-quantum ML-KEM-1024. Its salted SHA-256 goes on chain, so a swapped letter is refused.
>
> Try it in your browser: https://recoseal.vercel.app
> Proof: https://recoseal.vercel.app/proof
>
> Testnet only. #BuildBeforeQDay

## 2. How it works (reply to 1, with the video)

> How it works, in 60s 👇
> 1. Office registers ML-DSA-87 + ML-KEM-1024 keys on QoreChain
> 2. Writer seals the letter client-side (QoreSeal)
> 3. Hash committed in a hybrid-signed tx
> 4. Office opens → MATCH. Outsider → can't open. Swapped letter → REFUSED
>
> Code: https://github.com/DiveshK007/Sealette

Attach: `docs/media/recoseal-demo-720p.mp4`.

## 3. People's Choice (6–15 Dec)

> People's Choice voting for Build Before Q-Day is open on QoreX until 15 Dec.
>
> If a letter only one office can open sounds useful, Sealette (formerly RecoSeal) is here: https://build.qorechain.io/p/sealette
>
> #BuildBeforeQDay

## 4. Proof-first (any time)

> Sealette's on-chain record (office keys, letter commits) is checkable with no keys:
> `node verify-public.mjs samples/letter.txt` → MATCH
> `node verify-public.mjs samples/swapped.txt` → REFUSED
>
> Reads only public testnet REST. https://github.com/DiveshK007/Sealette #BuildBeforeQDay
