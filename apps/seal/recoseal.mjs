// Sealette (formerly RecoSeal): a letter sealed to one office qor1.
// The commit memo prefix stays recoseal-letter-v1. New seals are salted v2.
// The recorded testnet run is unsalted v1 and still verifies.
// Testnet (qorechain-diana) only. Keys stay in ~/.config/qday-w3 (or $QDAY_DIR).
//
//   node recoseal.mjs help

import { MsgSend } from "cosmjs-types/cosmos/bank/v1beta1/tx";
import { envelopeFromText, envelopeToText, open } from "@qorechain/qoreseal";
import { sealToAddresses } from "@qorechain/qoreseal/network";
import fs from "node:fs";
import path from "node:path";
import { load, sendTx, readCard, getJson, REST, CHAIN_ID, EXPLORER, c } from "./seal.mjs";
import { PURPOSE, sha256hex, memoFor, hashFromMemo, frameLetter, parsePayload, commitmentFor, newSalt } from "./letter.mjs";

const LETTERS = path.join(path.dirname(new URL(import.meta.url).pathname), "letters");

async function sealLetter(writer, office, letterFile, commitTx) {
  const w = load(writer), o = load(office);
  const letter = fs.readFileSync(letterFile);
  const salt = newSalt();
  const plaintext = frameLetter(letter, salt);
  const hash = commitmentFor(parsePayload(plaintext));
  const envelope = await sealToAddresses({
    rest: REST, chainId: CHAIN_ID, purpose: PURPOSE,
    recipients: [{ address: o.address, card: readCard(office) ?? undefined }], plaintext,
  });
  if (!commitTx) {
    // The commit: 1 uqor writer -> office, hybrid-signed (secp256k1 + ML-DSA-87), memo carries the hash.
    const msg = { typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: MsgSend.encode({ fromAddress: w.address, toAddress: o.address, amount: [{ denom: "uqor", amount: "1" }] }).finish() };
    commitTx = await sendTx(w, [msg], "hybrid", memoFor(hash));
  }
  fs.mkdirSync(LETTERS, { recursive: true });
  const id = `${Date.now()}`;
  fs.writeFileSync(path.join(LETTERS, `${id}.qoreseal`), envelopeToText(envelope));
  const record = { purpose: PURPOSE, version: 2, writer: w.address, office: o.address, envelope: `${id}.qoreseal`, commitTx };
  const recFile = path.join(LETTERS, `${id}.json`);
  fs.writeFileSync(recFile, JSON.stringify(record, null, 2));
  return { hash, record, recFile };
}

// Read the commit from public REST: memo hash, and that it went writer -> office.
async function readCommit(record) {
  const tx = await getJson(`/cosmos/tx/v1beta1/txs/${record.commitTx}`);
  if (!tx || tx.tx_response.code !== 0) throw new Error(`commit tx ${record.commitTx} not found or failed`);
  const m = tx.tx.body.messages[0];
  if (m.from_address !== record.writer || m.to_address !== record.office) throw new Error("commit tx is not writer -> office");
  const hash = hashFromMemo(tx.tx.body.memo);
  if (!hash) throw new Error(`commit memo is not ${PURPOSE}:<sha256>`);
  return { hash, height: tx.tx_response.height };
}

const latest = () => {
  const f = fs.existsSync(LETTERS) ? fs.readdirSync(LETTERS).filter((x) => x.endsWith(".json")).sort() : [];
  if (!f.length) throw new Error("no letter yet: run  node recoseal.mjs seal <writer> <office> <letter.txt>");
  return path.join(LETTERS, f.at(-1));
};

const cmds = {
  async seal(writer, office, letterFile) {
    if (!letterFile) throw new Error("usage: node recoseal.mjs seal <writer> <office> <letter.txt>");
    const { hash, record, recFile } = await sealLetter(writer, office, letterFile);
    console.log(`sealed to ${office} (${record.office}) with purpose ${PURPOSE}`);
    console.log(`commitment  v2 salted  sha256(salt || letter)  ${hash}`);
    console.log(`salt is inside the envelope only. It is not in this log and not on chain.`);
    console.log(`commit  ${c.g("on chain")}  ${EXPLORER}${record.commitTx}`);
    console.log(`record  ${path.relative(process.cwd(), recFile)}`);
  },

  // Demo of the attack: the writer seals a different letter but points at the old commit.
  async swap(writer, office, letterFile, recFile) {
    const old = JSON.parse(fs.readFileSync(recFile ?? latest(), "utf8"));
    const { recFile: f } = await sealLetter(writer, office, letterFile, old.commitTx);
    console.log(`swapped letter sealed to ${office}, reusing commit ${old.commitTx}`);
    console.log(`record  ${path.relative(process.cwd(), f)}   (now run: node recoseal.mjs open ${office})`);
  },

  async open(name, recFile) {
    const record = JSON.parse(fs.readFileSync(recFile ?? latest(), "utf8"));
    const acc = load(name);
    const envelope = envelopeFromText(fs.readFileSync(path.join(LETTERS, record.envelope), "utf8").trim());
    let pt;
    for (let i = acc.index; i >= 0 && !pt; i--) {
      try { pt = open({ chainId: CHAIN_ID, purpose: PURPOSE, envelope, keys: acc.sealKeys(i) }); } catch { /* next key */ }
    }
    if (!pt) { console.log(`${c.r("CANNOT OPEN")}: ${name} holds none of the keys this letter was sealed to`); process.exitCode = 1; return; }
    const parsed = parsePayload(pt);
    const got = commitmentFor(parsed);
    const commit = await readCommit(record);
    const kind = parsed.version === 2 ? "salted v2" : "unsalted v1";
    console.log(`opened by ${name} (${kind}):\n  "${new TextDecoder().decode(parsed.letter)}"`);
    if (parsed.version === 2) console.log(`salt (not on chain)  ${Buffer.from(parsed.salt).toString("hex")}`);
    console.log(`sha256 of letter   ${sha256hex(parsed.letter)}`);
    console.log(`commitment         ${got}`);
    console.log(`sha256 on chain    ${commit.hash}  (block ${commit.height})`);
    if (got === commit.hash) console.log(`${c.g("MATCH")}: this is the letter the writer committed (${kind})`);
    else { console.log(`${c.r("REFUSED")}: letter does not match the writer's on-chain commit`); process.exitCode = 1; }
  },
};

const HELP = `
Sealette (formerly RecoSeal), testnet. Uses the seal.mjs accounts.
Register writer and office first (node seal.mjs register <name>).

New seals are salted v2: memo recoseal-letter-v1:<sha256(salt || letter)>.
The salt stays inside the envelope. The recorded run (PROOF.md) is unsalted v1.

  node recoseal.mjs seal <writer> <office> <letter.txt>      seal to the office, commit the blinded hash
  node recoseal.mjs open <name> [letters/<id>.json]          open, compare the commitment with the chain
  node recoseal.mjs swap <writer> <office> <other.txt> [rec] different letter, same old commit -> REFUSED
`;

const [cmd, ...args] = process.argv.slice(2);
if (!cmd || !cmds[cmd]) { console.log(HELP); process.exit(cmd && cmd !== "help" ? 1 : 0); }
try {
  await cmds[cmd](...args);
} catch (e) {
  console.error(c.r(`error: ${e.message}`));
  process.exit(1);
}
