# Get started

Sealette for offices, writers, candidates and verifiers. Each list is in order, with the exact command or page for every step. The same guide is on the site: https://recoseal.vercel.app/guide

- **Testnet `qorechain-diana` only.** Test QOR has no value.
- **Your machine.** Letters are sealed and opened on your computer or in your browser tab. Never on chain.
- **One hash.** Per letter: a 1 uqor transfer, writer → office, memo `recoseal-letter-v1:<hash>`.

Jump to: [Office](#office) · [Writer](#writer) · [Candidate](#candidate) · [Verifier](#verifier) · [Questions](#questions)

## Office

You publish a key. Writers seal letters to it. Only you (and readers the writer adds) can open them.

1. **Install the CLI.** Needs Node.js 20.19 or newer (the pinned crypto packages require it).
   ```sh
   git clone https://github.com/DiveshK007/Sealette
   cd Sealette/apps/seal
   npm ci
   ```
2. **Create and fund a testnet account.**
   ```sh
   node seal.mjs init <name>
   node seal.mjs whoami
   ```
   Copy your `qor1` address. Open the [QoreChain faucet](https://dashboard.qorechain.io/faucet), sign in and paste the `qor1` (not an `0x` address). The recorded run started from 100 test QOR from it. Test QOR has no value. Your keys stay in `~/.config/qday-w3/` and are never printed.
3. **Register your keys.**
   ```sh
   node seal.mjs register <name>
   ```
   This puts your ML-DSA-87 signing key and ML-KEM-1024 encryption key on chain (public keys only), and signs your recipient card. Check it with `node seal.mjs lookup <name>`: key on chain, card valid.
   <!-- verify: use-readiness --> Or type your `qor1` in the *Office* field of [Seal to a real office](https://recoseal.vercel.app/use#seal-real) and leave the field: a line shows whether your keys are on chain. Choose your card under *Recipient cards* and the line checks it too.
4. **Publish your card.** Send `apps/seal/cards/<name>.json` to writers, or put it on your website. It is public: public keys and signatures, no secrets. Writers check it against the chain before they seal, and a card that does not match is refused.
5. **Give writers your `qor1`.** Writers seal to this address and commit to it. Put it next to your card.
6. **Watch for letters.** <!-- verify: ledger --> Open `/ledger?office=<your qor1>`: it lists the Sealette commits to your address, newest first, and says if older history was not read. Example: [the demo office](https://recoseal.vercel.app/ledger?office=qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d).
   ```sh
   node recoseal.mjs inbox <name>         # oldest is #1; add --all for older ones
   ```
   Anyone can send a memo with this prefix. A row says who committed it (*committed by qor1…*), not that the writer is genuine: compare the sender with the writer you expect. The letter itself comes by email or any other channel, as a `.qoreseal` file.
7. **Open a letter.**
   In the browser: make a decrypt-only key file, then use [Open with your key](https://recoseal.vercel.app/use#open-real) with the envelope, its record and that file.
   ```sh
   node recoseal.mjs export-key <name>
   ```
   The key file opens letters but cannot sign or move funds. Keep it secret anyway. <!-- verify: use-envelope-only --> The envelope and key are enough; the record is optional.
   With the CLI:
   ```sh
   node recoseal.mjs open <name> <record.json>
   node recoseal.mjs open <name> <envelope.qoreseal>   # no record: finds the commit by its hash in your inbox
   ```
   **MATCH** means this is the letter that `qor1` committed. **REFUSED** means it is not.
8. **Add a recovery key.** So a lost office key doesn't lose letters. Make a second account that the institution holds, not one person:
   ```sh
   node seal.mjs init recovery
   node seal.mjs register recovery
   ```
   Fund it first (step 2). Give writers its `qor1` and card. They add it with `--recovery <qor1>` or the *Recovery key* field on [Use it](https://recoseal.vercel.app/use#seal-real). Whoever holds it can read those letters, by design. Letters sealed without it are not covered.
9. **Rotate keys.**
   ```sh
   node seal.mjs rotate <name>
   ```
   Registers a new encryption key and signs a new card; the old card is then refused. Send writers the new card. Old letters still open: the old key comes back from the same mnemonic. Run `export-key` again for the browser. A key file holds every past key, so a stolen file still opens letters sealed before the rotation.

## Writer

You seal a letter to the office and commit its hash on chain. You can do it in the browser or with the CLI. The browser never holds a signing key.

1. **Install the CLI.** Needs Node.js 20.19 or newer (the pinned crypto packages require it). You need it to seal or commit with the CLI. Sealing in the browser needs no account. If you also commit with QoreX (step 6), the wallet's own account signs: skip steps 1 and 2.
   ```sh
   git clone https://github.com/DiveshK007/Sealette
   cd Sealette/apps/seal
   npm ci
   ```
2. **Create, fund and register your account.**
   ```sh
   node seal.mjs init <you>
   node seal.mjs whoami
   node seal.mjs register <you>
   ```
   Fund it from the [faucet](https://dashboard.qorechain.io/faucet) between `whoami` and `register` (paste the `qor1`; test QOR has no value). Your commit is signed twice, with secp256k1 and with ML-DSA-87, so your ML-DSA-87 key must be on chain first.
3. **Get the office's address and card.** Ask the office for its `qor1` and its card (`<name>.json`). For the CLI, save the card in `apps/seal/cards/` (any file name ending in `.json`; it is matched by address). In the browser, cards published on the site load by themselves; otherwise choose the file under *Recipient cards*.
4. **Write the letter.** Plain text, for example `letter.txt`. It stays on your machine; only the sealed envelope leaves it.
5. **Seal it.**
   In the browser: [Seal to a real office](https://recoseal.vercel.app/use#seal-real) reads each key from chain, checks each card, and seals. Add the candidate under *Readers* and an institution under *Recovery key* if you want. Download the envelope and the record.
   With the CLI (this seals and commits in one go):
   ```sh
   node recoseal.mjs seal <you> <office> letter.txt [--also <candidate>] [--recovery <key>]
   ```
   The envelope and record are written to `apps/seal/letters/`.
6. **Commit the hash.** Only for letters sealed in the browser.
   QoreX (experimental): with the QoreX wallet on testnet, press *Commit with QoreX* on [Use it](https://recoseal.vercel.app/use#seal-real); the wallet signs. It is built from the QoreX dApp guide and not yet tried with a real wallet. Your writer address is then the wallet's `qor1`, not the one from step 2: the office sees the letter as committed by the wallet. Or the CLI:
   ```sh
   node recoseal.mjs commit <you> <record.json>         # shows office, readers, memo
   node recoseal.mjs commit <you> <record.json> --yes   # signs and sends
   ```
   The commit is a 1 uqor transfer to the office with memo `recoseal-letter-v1:<sha256(salt || letter)>`. The salt stays inside the envelope, so nobody can guess a short letter from the hash. Commit only a letter you wrote: the office will see it as yours.
7. **Send the envelope.** <!-- verify: use-envelope-only --> Send the `.qoreseal` file to the office, by email or any channel. The `.json` record is optional; it helps the office find your commit. Only the readers you chose can open the letter.
   Anyone else who gets the files cannot read it, but can learn who it is for. The record names the office and every reader by `qor1`. The envelope shows its size and how many readers it has, and lets someone check whether an address they already know is one of them. If the readers' names are private, send only the envelope.
8. **Send the candidate the status link.** <!-- verify: ledger-status --> Send `/ledger?office=<office qor1>&writer=<your qor1>`. It shows that you committed a letter to that office, and when. Never the letter. Example: [demo writer to demo office](https://recoseal.vercel.app/ledger?office=qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d&writer=qor1eqyqrsettaa7pqtlef72wnqmkpq9mzvy0t5zfv).
   <!-- verify: use-status-link --> If you committed with QoreX, use the wallet's `qor1` as the writer. [Use it](https://recoseal.vercel.app/use#seal-real) shows the link with that address after the commit.
   <!-- verify: ledger-history --> Your own history: `/ledger?writer=<your qor1>` or `node recoseal.mjs history <you>`.

## Candidate

You can always see that a letter was committed. You can read it only if the writer added you as a reader.

1. **Open the status link.** <!-- verify: ledger-status --> Ask the writer for the link, or build it: `/ledger?office=<office qor1>&writer=<writer qor1>`. It shows who committed, when, and to which office. No account needed. [See the demo](https://recoseal.vercel.app/ledger?office=qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d&writer=qor1eqyqrsettaa7pqtlef72wnqmkpq9mzvy0t5zfv).
2. **Know what it means.** A commit proves the writer put a hash of one letter on chain, to that office, at that time. It does not show the letter, and it does not prove the envelope was sent. Commits are public: anyone with the two addresses sees the same.
3. **Want to read it? Become a reader.** Do steps 1–3 of the [Office](#office) list for yourself (install, account, register), then send the writer your `qor1` and card. They add you with `--also <your qor1>` or the *Readers* field. This must happen before they seal.
4. **Open it.** Get the envelope (and record) from the writer. Then open it like an office does: `node recoseal.mjs export-key <you>` and [Open with your key](https://recoseal.vercel.app/use#open-real), or:
   ```sh
   node recoseal.mjs open <you> <record.json>
   node recoseal.mjs open <you> <envelope.qoreseal> --office <office qor1>   # no record
   ```
   You see the same letter as the office. MATCH names who committed it and to which office, and says you opened it as a reader.

## Verifier

For judges and anyone else. Everything here reads public testnet data. No account, no keys.

1. **Re-read the recorded runs.** [Proof](https://recoseal.vercel.app/proof) loads the recorded commits (unsalted v1 on 2 Dec, salted v2 on 3 Dec) from public REST when you open it. [Judges](https://recoseal.vercel.app/judges) is the two-minute path. Repo copy: [PROOF.md](../PROOF.md).
2. **Look up any office or writer.** <!-- verify: ledger --> `/ledger?office=<qor1>` or `/ledger?writer=<qor1>` lists hybrid-signed commits with this memo prefix. If the same hash appears in more than one transaction, the earliest block is the commit; later ones are copies.
3. **Check a letter against the chain.** In the browser: [Verify](https://recoseal.vercel.app/#verify) hashes a letter in your tab and reads the memo. With the CLI (after step 1 of the Writer list):
   ```sh
   node verify-public.mjs samples/letter.txt      # MATCH, unsalted v1, exit 0
   node verify-public.mjs samples/swapped.txt     # REFUSED, exit 1
   node verify-public.mjs --salt 4900b18800ba9dde1d89d949194ef1de6258499ad263f557a4b7284c8f083055 samples/letter.txt   # MATCH, salted v2
   ```
4. **Open the explorer.** Explorer links need `?network=testnet`; without it the explorer opens mainnet and finds nothing.
   - [v1 commit 0BC22963…](https://explore.qore.network/tx/0BC229633F85AD5432386D6BEE9DC2DB612D49E5FD1422DF7068900DCFA328E0?network=testnet) · block 11155919
   - [v2 commit A4F28EEA…](https://explore.qore.network/tx/A4F28EEAF8378381657FC92EC6EC494260EE58AED58696F5122E226E7A0EBBDE?network=testnet) · block 11218377
5. **Check the chain's signature policy.** `GET https://api-testnet.qore.host/qorechain/pqc/v1/params` shows `hybrid_signature_mode_name: required` and `allow_classical_fallback: false`. A commit only counts in Sealette if it carries the ML-DSA-87 layer next to the secp256k1 signature; Proof and `verify-public.mjs` refuse it otherwise.

## Questions

**What does the chain store?**
Public keys, and per letter one 1 uqor transfer writer → office with memo `recoseal-letter-v1:<hash>`. Never the letter, never the envelope. The hash is `sha256(salt || letter)`, with the salt only inside the envelope. The first recorded commit (2 Dec) is the older unsalted `sha256(letter)` and still verifies.

**Can the writer change the letter later?**
Not without being caught. The office opens the envelope and compares it with the hash on chain; a different letter gives REFUSED. A writer can commit a new letter, but the old commit stays on chain with its block and time.

**What if the office loses its key?**
Letters sealed only to that key can't be opened: ask the writer to seal and commit again (a new seal has a new salt, so it needs a new commit). If the writer added the institution's recovery key, whoever holds it can open them. Rotating keys loses nothing: old keys come back from the same mnemonic.

**Who can see that a letter was sent?**
Anyone. The commit is a public transaction: writer address, office address, time and hash. Not the letter. Whoever has the envelope can see its size and how many readers it has, and can check whether an address they already know is one of them. The record, if the writer sends it, lists the office and every reader by address.

**Is this on mainnet?**
No. Testnet `qorechain-diana` only.

**What does it cost?**
Only test QOR, which has no value; the recorded run started from 100 test QOR from the faucet. A commit is a 1 uqor transfer plus a network fee. Registering keys is two more transactions, one per key; each key rotation is one more.

**Should I open letters in the browser?**
[Use it](https://recoseal.vercel.app/use) reads your key file in the tab and never sends it. But trusting the page means trusting whoever deploys it. For letters that matter, open with the CLI. More in [THREAT.md](THREAT.md) <!-- verify: security --> and on [Security](https://recoseal.vercel.app/security).
