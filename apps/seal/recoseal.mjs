// RecoSeal: a letter sealed to one office qor1, with its SHA-256 committed on chain.
// Testnet (qorechain-diana) only. Builds on the Workshop 3 seal.mjs accounts (~/.config/qday-w3).
//
//   node recoseal.mjs help

import { MsgSend } from "cosmjs-types/cosmos/bank/v1beta1/tx";
import { envelopeFromText, envelopeToText, open } from "@qorechain/qoreseal";
import { sealToAddresses } from "@qorechain/qoreseal/network";
import fs from "node:fs";
import path from "node:path";
import { load, sendTx, readCard, getJson, REST, CHAIN_ID, EXPLORER, c } from "./seal.mjs";
import { PURPOSE, sha256hex, memoFor, hashFromMemo } from "./letter.mjs";

const LETTERS = path.join(path.dirname(new URL(import.meta.url).pathname), "letters");

async function sealLetter(writer, office, letterFile, commitTx) {
  const w = load(writer), o = load(office);
  const plaintext = fs.readFileSync(letterFile);
  const hash = sha256hex(plaintext);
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
  const record = { purpose: PURPOSE, writer: w.address, office: o.address, envelope: `${id}.qoreseal`, commitTx };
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
    console.log(`sha256  ${hash}`);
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
    const got = sha256hex(pt);
    const commit = await readCommit(record);
    console.log(`opened by ${name}:\n  "${new TextDecoder().decode(pt)}"`);
    console.log(`sha256 of letter   ${got}`);
    console.log(`sha256 on chain    ${commit.hash}  (block ${commit.height})`);
    if (got === commit.hash) console.log(`${c.g("MATCH")}: this is the letter the writer committed`);
    else { console.log(`${c.r("REFUSED")}: letter does not match the writer's on-chain commit`); process.exitCode = 1; }
  },
};

const HELP = `
RecoSeal (testnet). Uses the seal.mjs accounts; register writer and office first (node seal.mjs register <name>).

  node recoseal.mjs seal <writer> <office> <letter.txt>     seal to the office, commit sha256 on chain (memo)
  node recoseal.mjs open <name> [letters/<id>.json]         open, hash, compare with the on-chain commit
  node recoseal.mjs swap <writer> <office> <other.txt> [rec] demo: different letter, same old commit -> REFUSED on open
`;

const [cmd, ...args] = process.argv.slice(2);
if (!cmd || !cmds[cmd]) { console.log(HELP); process.exit(cmd && cmd !== "help" ? 1 : 0); }
try {
  await cmds[cmd](...args);
} catch (e) {
  console.error(c.r(`error: ${e.message}`));
  process.exit(1);
}
