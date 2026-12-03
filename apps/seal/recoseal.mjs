// Sealette (formerly RecoSeal): a letter sealed to one office qor1.
// The commit memo prefix stays recoseal-letter-v1. New seals are salted v2.
// The recorded testnet run is unsalted v1 and still verifies.
// Testnet (qorechain-diana) only. Keys stay in ~/.config/qday-w3 (or $QDAY_DIR).
//
//   node recoseal.mjs help

import { MsgSend } from "cosmjs-types/cosmos/bank/v1beta1/tx";
import { envelopeFromText, envelopeToText, open, sealSeedFromMnemonic } from "@qorechain/qoreseal";
import { sealToAddresses } from "@qorechain/qoreseal/network";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { load, sendTx, readCard, getJson, REST, CHAIN_ID, EXPLORER, c } from "./seal.mjs";
import { PURPOSE, sha256hex, memoFor, frameLetter, parsePayload, commitmentFor, newSalt, parseSealArgs, openKeyJson, commitFacts, QOR1 } from "./letter.mjs";

const LETTERS = path.join(path.dirname(new URL(import.meta.url).pathname), "letters");

const CARDS = path.join(path.dirname(new URL(import.meta.url).pathname), "cards");
// A recipient is a local account name or a qor1 address. Its card comes from cards/ (by name, or by matching address).
function recipient(role, who) {
  const address = who.startsWith("qor1") ? who : load(who).address;
  let card = who.startsWith("qor1") ? null : readCard(who);
  if (!card && fs.existsSync(CARDS)) {
    for (const f of fs.readdirSync(CARDS).filter((x) => x.endsWith(".json"))) {
      const k = JSON.parse(fs.readFileSync(path.join(CARDS, f), "utf8"));
      if (k.address === address) card = k;
    }
  }
  return { role, address, card: card ?? undefined };
}

const commitMsg = (from, to) => ({ typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: MsgSend.encode({ fromAddress: from, toAddress: to, amount: [{ denom: "uqor", amount: "1" }] }).finish() });

async function sealLetter(writer, office, letterFile, commitTx, extra = []) {
  const w = load(writer);
  const recipients = [recipient("office", office), ...extra];
  const letter = fs.readFileSync(letterFile);
  const salt = newSalt();
  const plaintext = frameLetter(letter, salt);
  const hash = commitmentFor(parsePayload(plaintext));
  const envelope = await sealToAddresses({
    rest: REST, chainId: CHAIN_ID, purpose: PURPOSE,
    recipients: recipients.map(({ address, card }) => ({ address, card })), plaintext,
  });
  // The commit: 1 uqor writer -> office, hybrid-signed (secp256k1 + ML-DSA-87), memo carries the hash.
  if (!commitTx) commitTx = await sendTx(w, [commitMsg(w.address, recipients[0].address)], "hybrid", memoFor(hash));
  fs.mkdirSync(LETTERS, { recursive: true });
  const id = `${Date.now()}`;
  fs.writeFileSync(path.join(LETTERS, `${id}.qoreseal`), envelopeToText(envelope));
  const record = {
    purpose: PURPOSE, version: 2, writer: w.address, office: recipients[0].address,
    recipients: recipients.map(({ role, address }) => ({ role, address })), envelope: `${id}.qoreseal`, commitTx,
  };
  const recFile = path.join(LETTERS, `${id}.json`);
  fs.writeFileSync(recFile, JSON.stringify(record, null, 2));
  return { hash, record, recFile };
}

// Read the commit from public REST: one hybrid-signed MsgSend writer -> office with the hash in the memo.
async function readCommit(record) {
  const f = commitFacts(await getJson(`/cosmos/tx/v1beta1/txs/${record.commitTx}`));
  if (!f.ok) throw new Error(`commit tx ${record.commitTx} not found or failed`);
  if (!f.msgSend) throw new Error("commit tx is not a single MsgSend");
  if (!f.hybrid) throw new Error("commit tx has no ML-DSA-87 hybrid signature layer");
  if (f.from !== record.writer || f.to !== record.office) throw new Error(`commit tx is ${f.from} -> ${f.to}, not the record's writer -> office`);
  if (!f.hash) throw new Error(`commit memo is not ${PURPOSE}:<sha256>`);
  return f;
}

const latest = () => {
  const f = fs.existsSync(LETTERS) ? fs.readdirSync(LETTERS).filter((x) => x.endsWith(".json")).sort() : [];
  if (!f.length) throw new Error("no letter yet: run  node recoseal.mjs seal <writer> <office> <letter.txt>");
  return path.join(LETTERS, f.at(-1));
};

const readRecord = (recFile) => { const f = recFile ?? latest(); return { f, record: JSON.parse(fs.readFileSync(f, "utf8")) }; };
const extraRecipients = (also, recovery) => [...also.map((x) => recipient("reader", x)), ...(recovery ? [recipient("recovery", recovery)] : [])];

const cmds = {
  async seal(...argv) {
    const { positional: [writer, office, letterFile], also, recovery } = parseSealArgs(argv);
    if (!letterFile) throw new Error("usage: node recoseal.mjs seal <writer> <office> <letter.txt> [--also a,b] [--recovery name]");
    const { hash, record, recFile } = await sealLetter(writer, office, letterFile, null, extraRecipients(also, recovery));
    console.log(`sealed to ${record.recipients.map((r) => `${r.role} ${r.address}`).join(", ")} with purpose ${PURPOSE}`);
    console.log(`commitment  v2 salted  sha256(salt || letter)  ${hash}`);
    console.log(`salt is inside the envelope only. It is not in this log and not on chain.`);
    console.log(`commit  ${c.g("on chain")}  ${EXPLORER}${record.commitTx}`);
    console.log(`record  ${path.relative(process.cwd(), recFile)}`);
  },

  // Demo of the attack: the writer seals a different letter but points at the old commit.
  async swap(...argv) {
    const { positional: [writer, office, letterFile, recFile], also, recovery } = parseSealArgs(argv);
    const { record: old } = readRecord(recFile);
    const { recFile: f } = await sealLetter(writer, office, letterFile, old.commitTx, extraRecipients(also, recovery));
    console.log(`swapped letter sealed to ${office}, reusing commit ${old.commitTx}`);
    console.log(`record  ${path.relative(process.cwd(), f)}   (now run: node recoseal.mjs open ${office})`);
  },

  // For a letter sealed on the website: the browser gave a record with the hash; this signs and sends the commit.
  // Signing keys stay in the CLI; the website never sees them. You are vouching for a letter you can't read here,
  // so it shows what will be signed and sends only with --yes.
  async commit(writer, recFile, yes) {
    if (!recFile) throw new Error("usage: node recoseal.mjs commit <writer> <record.json> [--yes]");
    const { record } = readRecord(recFile);
    if (record.commitTx) throw new Error(`already committed: ${record.commitTx}`);
    if (record.purpose !== PURPOSE || !/^[0-9a-f]{64}$/.test(record.hash ?? "") || !QOR1.test(record.office ?? "")) throw new Error("not a Sealette record from the website");
    if (record.recipients && record.recipients[0]?.address !== record.office) throw new Error("record's first recipient is not its office");
    const w = load(writer);
    console.log(`from     ${writer} ${w.address}`);
    console.log(`to       office ${record.office} (1 uqor)`);
    for (const r of record.recipients ?? []) console.log(`reader   ${r.role} ${r.address}`);
    console.log(`memo     ${memoFor(record.hash)}`);
    console.log(c.d("This hash is the letter you sealed on the website. Commit only a letter you wrote: the office will see it as yours."));
    if (yes !== "--yes") { console.log(`not sent. Re-run with --yes to sign and send:  node recoseal.mjs commit ${writer} ${recFile} --yes`); return; }
    record.commitTx = await sendTx(w, [commitMsg(w.address, record.office)], "hybrid", memoFor(record.hash));
    record.writer = w.address;
    fs.writeFileSync(recFile, JSON.stringify(record, null, 2));
    console.log(`commit  ${c.g("on chain")}  ${EXPLORER}${record.commitTx}`);
    console.log(`memo    ${memoFor(record.hash)}`);
    console.log(`record  ${recFile} (send it with the envelope to the office)`);
  },

  async open(name, recFile) {
    const { f, record } = readRecord(recFile);
    const acc = load(name);
    // basename: a record from elsewhere names its envelope; it may not point outside the record's folder.
    const envelope = envelopeFromText(fs.readFileSync(path.join(path.dirname(f), path.basename(String(record.envelope))), "utf8").trim());
    let pt;
    for (let i = acc.index; i >= 0 && !pt; i--) {
      try { pt = open({ chainId: CHAIN_ID, purpose: PURPOSE, envelope, keys: acc.sealKeys(i) }); } catch { /* next key */ }
    }
    if (!pt) { console.log(`${c.r("CANNOT OPEN")}: ${name} holds none of the keys this letter was sealed to`); process.exitCode = 1; return; }
    if (!record.commitTx) throw new Error(`opened, but not committed yet: node recoseal.mjs commit <writer> ${f}`);
    const parsed = parsePayload(pt);
    const got = commitmentFor(parsed);
    const commit = await readCommit(record);
    const kind = parsed.version === 2 ? "salted v2" : "unsalted v1";
    const role = record.recipients?.find((r) => r.address === acc.address)?.role ?? (acc.address === record.office ? "office" : "reader");
    console.log(`opened by ${name} as ${role} (${kind}):\n  "${new TextDecoder().decode(parsed.letter)}"`);
    if (parsed.version === 2) console.log(`salt (not on chain)  ${Buffer.from(parsed.salt).toString("hex")}`);
    console.log(`sha256 of letter   ${sha256hex(parsed.letter)}`);
    console.log(`commitment         ${got}`);
    console.log(`sha256 on chain    ${commit.hash}  (block ${commit.height})`);
    console.log(`committed by       ${commit.from} -> office ${commit.to}, hybrid-signed${acc.address === commit.to ? "" : `  (${name} is a reader, not that office)`}`);
    if (got === commit.hash) console.log(`${c.g("MATCH")}: this is the letter ${commit.from} committed (${kind})`);
    else { console.log(`${c.r("REFUSED")}: letter does not match the writer's on-chain commit`); process.exitCode = 1; }
  },

  // Decrypt-only key file for the website's "Open with your key". Holds QoreSeal seeds, not the mnemonic.
  async "export-key"(name) {
    const acc = load(name);
    const seeds = [];
    for (let i = acc.index; i >= 0; i--) seeds.push(sealSeedFromMnemonic({ mnemonic: acc.saved.mnemonic, index: i }));
    const dir = path.join(process.env.QDAY_DIR ?? path.join(os.homedir(), ".config", "qday-w3"), "open-keys");
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const out = path.join(dir, `${name}.json`);
    fs.writeFileSync(out, JSON.stringify(openKeyJson({ chainId: CHAIN_ID, address: acc.address, seeds })), { mode: 0o600 });
    console.log(`open key for ${name} (${acc.address}), ${seeds.length} key${seeds.length > 1 ? "s" : ""}  ->  ${out}`);
    console.log(c.d("decrypt-only: it opens letters, it cannot sign or move funds. Still secret: never commit or upload it."));
  },
};

const HELP = `
Sealette (formerly RecoSeal), testnet. Uses the seal.mjs accounts.
Register writer and office first (node seal.mjs register <name>).

New seals are salted v2: memo recoseal-letter-v1:<sha256(salt || letter)>.
The salt stays inside the envelope. The recorded run (PROOF.md) is unsalted v1.

  node recoseal.mjs seal <writer> <office> <letter.txt> [--also a,b] [--recovery name]
                                                             seal to the office (+ readers, + a recovery key), commit the blinded hash
  node recoseal.mjs open <name> [letters/<id>.json]          open as any recipient, compare the commitment with the chain
  node recoseal.mjs swap <writer> <office> <other.txt> [rec] different letter, same old commit -> REFUSED
  node recoseal.mjs commit <writer> <record.json> [--yes]    commit a letter sealed on the website (shows it first; signing stays here)
  node recoseal.mjs export-key <name>                        decrypt-only key file for the website's "Open with your key"

Recipients are local account names or qor1 addresses with a card in cards/.
`;

const [cmd, ...args] = process.argv.slice(2);
if (!cmd || !cmds[cmd]) { console.log(HELP); process.exit(cmd && cmd !== "help" ? 1 : 0); }
try {
  await cmds[cmd](...args);
} catch (e) {
  console.error(c.r(`error: ${e.message}`));
  process.exit(1);
}
