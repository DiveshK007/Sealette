# Share sheet (draft)

**Draft for Divesh. Nothing has been posted anywhere.** Whether, where and when to share is his decision.

## The paragraph

> **Sealette** (formerly RecoSeal) is my entry in QoreChain's *Build Before Q-Day* (Encrypted Apps). A recommendation letter is sealed on the writer's own machine to one admissions office's on-chain post-quantum key (ML-KEM-1024), so only that office can open it, and a hash committed on chain stops the writer from quietly swapping the letter later. It runs on QoreChain testnet only (test QOR has no value). If you have a few minutes, please take a look: the fest page is https://build.qorechain.io/p/sealette, the live demo is https://recoseal.vercel.app (try sealing and opening a letter in your browser; `/proof` re-reads the real transactions), and the code is https://github.com/DiveshK007/Sealette. If you already hold QOR and want to vote, People's Choice voting is 6–15 Dec on QoreX; the Community picks list has no prize.

## Check it yourself, no keys needed

```sh
git clone https://github.com/DiveshK007/Sealette && cd Sealette/apps/seal
npm ci && npm test
node verify-public.mjs samples/letter.txt    # MATCH (exit 0): the recorded commit on testnet
node verify-public.mjs samples/swapped.txt   # REFUSED (exit 1): a swapped letter fails
```

## Notes for Divesh before sharing

- People's Choice: 6–15 Dec 2026 (UTC) on QoreX, mainnet wallets with at least 10 QOR, 3 votes per wallet, max one per project, counts hidden until 16 Dec. The team cannot vote for its own project.
- Community picks (visible now) has no prize.
- Keep the ask to "please look". No incentives, no vote swaps ("vote for me and I'll vote for you"), no asking people to create wallets to vote. The rules remove projects for vote manipulation.
- Every on-chain claim the repo makes is re-read from testnet in CI (`scripts/verify-claims.mjs`), so links in this paragraph can be checked.
