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
import { load, sendTx, readCard, REST, CHAIN_ID, EXPLORER, c } from "./seal.mjs";
import { PURPOSE, sha256hex, memoFor, frameLetter, parsePayload, commitmentFor, newSalt, parseSealArgs, openKeyJson, commitFacts, isQor1, earliestFirst, pickCommit, listCommitsWith, printable, printableLines, parsePrintable } from "./letter.mjs";

const LETTERS = path.join(path.dirname(new URL(import.meta.url).pathname), "letters");

const CARDS = path.join(path.dirname(new URL(import.meta.url).pathname), "cards");
// A recipient is a local account name or a qor1 address. Its card comes from cards/ (by name, or by matching address).
function recipient(role, who) {
  const address = addressOf(who);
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

// Public REST answer as {ok, body}; the body is kept on errors (pruned history says "lowest height is N" in a 500).
// Every string in it is made printable: chain data is printed and must not carry terminal codes.
async function rest(p) {
  const r = await fetch(`${REST}${p}`);
  const text = await r.text();
  let body = {};
  try { body = parsePrintable(text); } catch { /* not JSON: keep {} */ }
  return { ok: r.ok, body };
}

// Read the commit from public REST: one hybrid-signed MsgSend writer -> office with the hash in the memo.
async function readCommit(record) {
  if (!/^[0-9A-F]{64}$/i.test(record.commitTx)) throw new Error(`record commitTx is not a tx hash: ${record.commitTx}`);
  checkAddress("record writer", record.writer);
  const { ok, body } = await rest(`/cosmos/tx/v1beta1/txs/${record.commitTx}`);
  const f = commitFacts(ok ? body : null);
  if (!f.ok) throw new Error(`commit tx ${record.commitTx} not found or failed`);
  if (!f.msgSend) throw new Error("commit tx is not a single MsgSend");
  if (!f.hybrid) throw new Error("commit tx has no ML-DSA-87 hybrid signature layer");
  if (f.from !== record.writer || f.to !== record.office) throw new Error(`commit tx is ${f.from} -> ${f.to}, not the record's writer -> office`);
  if (!f.hash) throw new Error(`commit memo is not ${PURPOSE}:<sha256>`);
  return { ...f, tx: record.commitTx.toUpperCase() };
}

// Typed or read from a file: lower-case qor1 bech32 with a valid checksum (it goes into the search query).
function checkAddress(what, a) {
  if (!isQor1(a)) throw new Error(`${what} ${a}: not a valid qor1 address (checksum fails — check for a typo)`);
  return a;
}
// A local account name or a qor1 address.
const addressOf = (who) => (who?.startsWith("qor1") ? checkAddress("address", who) : load(who).address);

const PAGES = 10, LIMIT = 50;
// Every Sealette commit to an office or from a writer, oldest first (page loop in letter.mjs, tested offline).
const listCommits = (who, maxPages = 1) => listCommitsWith(rest, who, maxPages, LIMIT);
// Rule 4, a partial read: what was not read, and where the read looked. Never call a partial result complete.
const partial = (r) => r.more || r.prunedBelow != null;
const unread = (r) => [r.more && "older transfers were not read", r.prunedBelow != null && `blocks below ${r.prunedBelow} are not served`].filter(Boolean).join(" and ");
const within = (r, n) => [r.more && `among the newest ${n} transfers`, r.prunedBelow != null && `in blocks from ${r.prunedBelow} up`].filter(Boolean).join(" ");

const utc = (t) => (t ? t.replace("T", " ").replace(/(\.\d+)?Z$/, " UTC") : "time unknown");

async function ledger(side, argv) {
  const all = argv.includes("--all");
  const who = argv.find((a) => a !== "--all");
  if (!who) throw new Error(`usage: node recoseal.mjs ${side === "office" ? "inbox <office" : "history <writer"} name|qor1> [--all]`);
  const address = addressOf(who);
  const pages = all ? PAGES : 1;
  const res = await listCommits({ [side]: address }, pages);
  // Copies are judged against office inboxes: for a writer, also read the inbox of each office it sent to (as
  // apps/web/ledger.js does), so re-sending someone else's hash shows as a copy.
  // shortcut: one inbox read per office the writer sent to; fine for a handful, batch it if writers send to dozens.
  const inboxes = side === "writer" ? await Promise.all([...new Set(res.commits.map((r) => r.to))].map((o) => listCommits({ office: o }, pages))) : [];
  const reads = [...inboxes, res];
  const merged = earliestFirst([...new Map(reads.flatMap((r) => r.commits).map((r) => [r.tx, r])).values()]);
  const rows = side === "writer" ? merged.filter((r) => r.from === address) : merged;
  const lows = reads.map((r) => r.prunedBelow).filter((n) => n != null);
  const read = { more: reads.some((r) => r.more), prunedBelow: lows.length ? Math.max(...lows) : null };
  console.log(`${side === "office" ? "to office" : "from writer"} ${address}: ${rows.length} Sealette commit${rows.length === 1 ? "" : "s"}, oldest first`);
  if (!rows.length) console.log(c.d(`  none found${partial(read) ? ` ${within(read, pages * LIMIT)}` : ""}`));
  rows.forEach((r, i) => {
    const first = pickCommit(merged.filter((m) => m.to === r.to), r.hash).commit, k = rows.indexOf(first) + 1; // rule 1: per office
    const party = side === "office" ? `committed by ${r.from}` : `to office ${r.to}`;
    const flag = first === r ? "" : `  ${c.r(k ? `copy of #${k}` : `copy of block ${first.height} by ${first.from}`)}`;
    console.log(`#${i + 1}  ${utc(r.time)}  block ${r.height}  ${party}  ${r.hash.slice(0, 16)}…  tx ${r.tx}${flag}`);
  });
  if (partial(read)) {
    console.log(c.d(`${unread(read)}${read.more && !all ? ` (add --all to read up to ${PAGES} pages)` : ""}: older commits may exist, and a row not marked as a copy may copy one of them`));
  }
}

const latest = () => {
  const f = fs.existsSync(LETTERS) ? fs.readdirSync(LETTERS).filter((x) => x.endsWith(".json")).sort() : [];
  if (!f.length) throw new Error("no letter yet: run  node recoseal.mjs seal <writer> <office> <letter.txt>");
  return path.join(LETTERS, f.at(-1));
};

const readRecord = (recFile) => { const f = recFile ?? latest(); return { f, record: parsePrintable(fs.readFileSync(f, "utf8")) }; };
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
    if (record.purpose !== PURPOSE || !/^[0-9a-f]{64}$/.test(record.hash ?? "") || !record.office) throw new Error("not a Sealette record from the website");
    checkAddress("record office", record.office);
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

  // With a record that has commitTx: read that tx, then look in the office's inbox for an earlier commit of the same
  // hash (the earliest counts). With an envelope alone (or a record with no commitTx): find the commit by its hash in
  // the office's inbox, earliest block wins. Office: --office, else the record's office, else the opener's own address.
  async open(name, ...argv) {
    const o = argv.indexOf("--office");
    const officeArg = o < 0 ? null : argv.splice(o, 2)[1];
    if (o >= 0 && !officeArg) throw new Error("--office needs a qor1 address or account name");
    const file = argv[0];
    const bare = file?.endsWith(".qoreseal");
    const { f, record } = bare ? { f: file, record: {} } : readRecord(file);
    if (record.office != null) checkAddress("record office", record.office);
    const typed = officeArg ? addressOf(officeArg) : null;
    if (typed && record.office && typed !== record.office) {
      console.log(`${c.r("REFUSED")}: record names office ${record.office}, you asked for ${typed}`);
      process.exitCode = 1;
      return;
    }
    const acc = load(name);
    // basename: a record from elsewhere names its envelope; it may not point outside the record's folder.
    const envelope = envelopeFromText(fs.readFileSync(bare ? f : path.join(path.dirname(f), path.basename(String(record.envelope))), "utf8").trim());
    let pt;
    for (let i = acc.index; i >= 0 && !pt; i--) {
      try { pt = open({ chainId: CHAIN_ID, purpose: PURPOSE, envelope, keys: acc.sealKeys(i) }); } catch { /* next key */ }
    }
    if (!pt) { console.log(`${c.r("CANNOT OPEN")}: ${name} holds none of the keys this letter was sealed to`); process.exitCode = 1; return; }
    const parsed = parsePayload(pt);
    const got = commitmentFor(parsed);
    const known = typed ?? record.office ?? null;
    const office = known ?? acc.address;
    // commit: the tx the verdict rests on. earliest: the earliest commit of this hash found in the inbox read.
    let commit, earliest = null, copies = [], read = { more: false, prunedBelow: null }, checkFailed = null;
    if (record.commitTx) {
      commit = await readCommit(record);
      if (got === commit.hash) {
        try {
          read = await listCommits({ office }, PAGES);
          // The record's tx may be older than the rows read: count it too (before rows of its block: it was not read).
          const rows = read.commits.some((r) => r.tx === commit.tx) ? read.commits : [commit, ...read.commits];
          earliest = pickCommit(rows, got).commit;
        } catch (e) { checkFailed = e.message; }
      }
    } else {
      read = await listCommits({ office }, PAGES);
      ({ commit, copies } = pickCommit(read.commits, got));
      earliest = commit;
    }
    const kind = parsed.version === 2 ? "salted v2" : "unsalted v1";
    // Office not given: we searched the opener's own inbox, so "office" would only echo that guess.
    const role = record.recipients?.find((r) => r.address === acc.address)?.role ?? (!known ? "recipient" : acc.address === known ? "office" : "reader");
    console.log(`opened by ${name} as ${role} (${kind}):\n  "${printableLines(new TextDecoder().decode(parsed.letter))}"`);
    if (parsed.version === 2) console.log(`salt (not on chain)  ${Buffer.from(parsed.salt).toString("hex")}`);
    console.log(`sha256 of letter   ${sha256hex(parsed.letter)}`);
    console.log(`commitment         ${got}`);
    if (!known) console.log(c.d(`office assumed: ${name}'s own address ${office}. If ${name} is a reader, add --office <qor1>.`));
    if (!commit) {
      if (partial(read)) console.log(`${c.r("NOT FOUND")}: no Sealette commit of this letter to office ${office} ${within(read, PAGES * LIMIT)} (${unread(read)}, so it may still be committed)`);
      else console.log(`${c.r("NOT COMMITTED YET")}: no hybrid-signed Sealette commit of this letter to office ${office}`);
      if (record.hash) console.log(c.d(`to commit it as the writer:  node recoseal.mjs commit <writer> ${printable(f)}`));
      process.exitCode = 1;
      return;
    }
    if (!record.commitTx) {
      console.log(`commit tx          ${commit.tx}  (${partial(read) ? "earliest of the transfers read" : "earliest block with this hash in the office's inbox"})`);
      for (const k of copies) console.log(`copy               ${k.tx}  (block ${k.height}, sent by ${k.from}; later, not the commit)`);
    }
    console.log(`sha256 on chain    ${commit.hash}  (block ${commit.height})`);
    console.log(`committed by       ${commit.from} -> office ${commit.to}, hybrid-signed${acc.address === commit.to ? "" : `  (${name} is a reader, not that office)`}`);
    if (earliest && earliest.tx !== commit.tx) console.log(`earlier commit     ${earliest.tx}  (block ${earliest.height}, sent by ${earliest.from}): the record's tx is a later copy; the earliest commit counts`);
    if (checkFailed) console.log(c.r(`copy check         could not run (${checkFailed}): an earlier commit of this letter in the office's inbox was not looked for`));
    const caveat = partial(read) ? `; earliest among the transactions read: ${unread(read)}, so an earlier commit could exist` : "";
    if (got !== commit.hash) { console.log(`${c.r("REFUSED")}: letter does not match the writer's on-chain commit`); process.exitCode = 1; }
    else if (record.commitTx && earliest && earliest.from !== record.writer) {
      console.log(`${c.r("REFUSED")}: the earliest commit of this letter was sent by ${earliest.from}, not by the record's writer`);
      process.exitCode = 1;
    } else console.log(`${c.g("MATCH")}: this is the letter ${(earliest ?? commit).from} committed (${kind})${caveat}${record.commitTx ? "" : ". Check that this is the writer you expect."}`);
  },

  // Read-only ledgers from public REST. "committed by" is whoever sent the tx, not a verified writer.
  inbox: (...argv) => ledger("office", argv),
  history: (...argv) => ledger("writer", argv),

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
                                                             (an earlier commit of the same hash in the office's inbox counts)
  node recoseal.mjs open <name> <file.qoreseal> [--office qor1]
                                                             envelope only: find its commit in the office's inbox (earliest block
                                                             wins; later txs with the same hash are copies). Office defaults to
                                                             <name>; with a record, --office must match its office
  node recoseal.mjs inbox <office> [--all]                   every Sealette commit to an office, oldest is #1 (--all: up to 10 pages)
  node recoseal.mjs history <writer> [--all]                 every Sealette commit from a writer, oldest is #1; copies are judged
                                                             against each office's inbox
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
  console.error(c.r(`error: ${printable(e.message)}`));
  process.exit(1);
}
