// recoseal.mjs open / inbox / history as child processes, offline: a local test node stands in for the testnet REST
// (QORE_REST) and throwaway accounts made by `node seal.mjs init` live in a temp QDAY_DIR (never ~/.config/qday-w3).
// Test data only: no tx here is real. Run: npm test
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { deriveSealKeys, envelopeToText, seal } from "@qorechain/qoreseal";
import { PURPOSE, frameLetter, newSalt, commitmentFor, parsePayload } from "./letter.mjs";

const run = promisify(execFile);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sealette-cli-"));
const KEYS = path.join(tmp, "keys");

// ---- test node: tx search shaped like the live one (as in parity.test.mjs and the e2e stub), plus tx by hash ----
let chain = [], below = null, searchDown = false; // chain: oldest first; below: pruned history; searchDown: search fails
let network = "qorechain-diana"; // what node_info answers
function search(u) {
  if (searchDown) return [500, { code: 13, message: "search is down" }];
  const m = /^(transfer\.recipient|message\.sender)='([^']+)'(?: AND tx\.height>=(\d+))?$/.exec(u.searchParams.get("query"));
  if (!m) return [400, { code: 3, message: "bad query" }];
  const from = Number(m[3] ?? 0);
  const all = chain.filter((r) => r.tx.body.messages[0][m[1] === "message.sender" ? "from_address" : "to_address"] === m[2]);
  if (below && from < below && all.some((r) => Number(r.height) < below)) return [500, { code: 13, message: `height ${below - 1} is not available, lowest height is ${below}` }];
  const hit = all.filter((r) => Number(r.height) >= from).sort((a, b) => Number(a.height) - Number(b.height)); // stable: chain order in a block
  if (u.searchParams.get("order_by") === "ORDER_BY_DESC") hit.reverse();
  const limit = Number(u.searchParams.get("limit")), page = Number(u.searchParams.get("page"));
  if (page > Math.max(1, Math.ceil(hit.length / limit))) return [500, { code: 13, message: "failed to search for txs: page should be within range" }];
  return [200, { tx_responses: hit.slice((page - 1) * limit, page * limit), total: String(hit.length) }];
}
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://node");
  if (u.pathname === "/cosmos/base/tendermint/v1beta1/node_info") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ default_node_info: { network } })); }
  const m = /^\/cosmos\/tx\/v1beta1\/txs\/([0-9A-F]{64})$/.exec(u.pathname), r = m && chain.find((t) => t.txhash === m[1]);
  const [status, body] = u.pathname === "/cosmos/tx/v1beta1/txs" ? search(u) : r ? [200, { tx: r.tx, tx_response: r }] : [404, { code: 5, message: "tx not found" }];
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const env = { ...process.env, QORE_REST: `http://127.0.0.1:${server.address().port}`, QDAY_DIR: KEYS };
after(() => { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

const cli = async (file, ...args) => {
  try { const { stdout, stderr } = await run(process.execPath, [path.join(HERE, file), ...args], { env, cwd: tmp }); return { code: 0, raw: stdout + stderr }; }
  catch (e) { return { code: e.code, raw: `${e.stdout}${e.stderr}` }; }
};
const plain = (s) => s.replace(/\x1b\[[0-9;]*m/g, ""); // the CLI's own colours
const recoseal = async (...args) => { const r = await cli("recoseal.mjs", ...args); return { ...r, out: plain(r.raw) }; };

// ---- throwaway accounts and letters ----
const [office, writer, eve, reader] = await Promise.all(["office", "writer", "eve", "reader"].map(async (n) => /qor1[0-9a-z]+/.exec((await cli("seal.mjs", "init", n)).raw)[0]));
const keysOf = (n) => deriveSealKeys({ mnemonic: JSON.parse(fs.readFileSync(path.join(KEYS, `${n}.json`), "utf8")).mnemonic, index: 0 });
let files = 0;
function letter(text, to = ["office"]) {
  const plaintext = frameLetter(Buffer.from(text), newSalt());
  const file = path.join(tmp, `letter-${++files}.qoreseal`);
  fs.writeFileSync(file, envelopeToText(seal({ chainId: "qorechain-diana", purpose: PURPOSE, recipients: to.map(keysOf), plaintext })));
  return { file, hash: commitmentFor(parsePayload(plaintext)) };
}
function record(l, fields) {
  const file = path.join(tmp, `record-${++files}.json`);
  fs.writeFileSync(file, JSON.stringify({ purpose: PURPOSE, version: 2, office, envelope: path.basename(l.file), ...fields }));
  return file;
}
const id = (n) => n.toString(16).toUpperCase().padStart(64, "0");
const tx = (n, height, { from = writer, to = office, hash, hybrid = true } = {}) => ({
  code: 0, height: String(height), timestamp: "2026-12-04T10:00:00Z", txhash: id(n),
  tx: { body: { memo: hash ? `${PURPOSE}:${hash}` : "", extension_options: hybrid ? [{ "@type": "/qorechain.pqc.v1.PQCHybridSignature" }] : [],
    messages: [{ "@type": "/cosmos.bank.v1beta1.MsgSend", from_address: from, to_address: to }] } },
});
const fillers = (count, height) => Array.from({ length: count }, (_, i) => tx(1000 + i, height + i, { hybrid: false })); // plain transfers
const reset = (txs, prunedBelow = null) => { chain = txs; below = prunedBelow; searchDown = false; };

test("open with only the envelope: earliest commit counts, later same-hash txs are copies; nothing on chain is NOT COMMITTED YET", async () => {
  const L = letter("Dear office, I recommend A. Student.\n");
  reset([]);
  let r = await recoseal("open", "office", L.file);
  assert.equal(r.code, 1);
  assert.match(r.out, new RegExp(`NOT COMMITTED YET: no hybrid-signed Sealette commit of this letter to office ${office}`));

  // Eve's copy B sits in the same block as the writer's A, after it; F is a later copy.
  reset([tx(1, 100, { hash: L.hash }), tx(2, 100, { from: eve, hash: L.hash }), tx(3, 200, { from: eve, hash: L.hash })]);
  r = await recoseal("open", "office", L.file);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, new RegExp(`commit tx          ${id(1)}  \\(earliest block with this hash in the office's inbox\\)`));
  assert.match(r.out, new RegExp(`copy               ${id(2)}  \\(block 100, sent by ${eve}; later, not the commit\\)`));
  assert.match(r.out, new RegExp(`copy               ${id(3)}  \\(block 200, sent by ${eve}`));
  assert.equal(r.out.trim().split("\n").at(-1), `MATCH: this is the letter ${writer} committed (salted v2). Check that this is the writer you expect.`);
});

test("partial reads: NOT FOUND (never NOT COMMITTED YET) past 10 pages or below pruned blocks; a found commit says what was not read", async () => {
  const L = letter("Pruned and paged.\n");
  reset([tx(1, 1, { hash: L.hash }), ...fillers(500, 10)]); // the commit is older than the newest 500 transfers
  let r = await recoseal("open", "office", L.file);
  assert.equal(r.code, 1);
  assert.match(r.out, new RegExp(`NOT FOUND: no Sealette commit of this letter to office ${office} among the newest 500 transfers \\(older transfers were not read, so it may still be committed\\)`));
  assert.doesNotMatch(r.out, /NOT COMMITTED/);

  reset([tx(1, 5, { hash: L.hash }), ...fillers(3, 12)], 10); // the node no longer serves block 5
  r = await recoseal("open", "office", L.file);
  assert.equal(r.code, 1);
  assert.match(r.out, /NOT FOUND: .* in blocks from 10 up \(blocks below 10 are not served, so it may still be committed\)/);

  reset([tx(1, 5, { from: eve, hash: L.hash }), tx(2, 12, { hash: L.hash })], 10); // eve's older tx is below the pruned blocks
  r = await recoseal("open", "office", L.file);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, new RegExp(`MATCH: this is the letter ${writer} committed \\(salted v2\\); earliest among the transactions read: blocks below 10 are not served, so an earlier commit could exist`));

  r = await recoseal("inbox", "office");
  assert.match(r.out, new RegExp(`#1 .* tx ${id(2)}\n`)); // not marked as a copy: eve's tx is not served
  assert.match(r.out, /blocks below 10 are not served: older commits may exist, and a row not marked as a copy may copy one of them/);

  reset(fillers(51, 10));
  r = await recoseal("inbox", office);
  assert.match(r.out, /none found among the newest 50 transfers\n/);
  assert.match(r.out, /older transfers were not read \(add --all to read up to 10 pages\)/);
});

test("--office: a different office than the record's is refused; a mistyped address fails the checksum (also in commit)", async () => {
  const L = letter("For the office and a reader.\n", ["office", "reader"]);
  const rec = record(L, { recipients: [{ role: "office", address: office }, { role: "reader", address: reader }], hash: L.hash });
  reset([tx(1, 100, { hash: L.hash })]);
  let r = await recoseal("open", "reader", rec, "--office", writer);
  assert.equal(r.code, 1);
  assert.match(r.out, new RegExp(`REFUSED: record names office ${office}, you asked for ${writer}`));
  assert.doesNotMatch(r.out, /opened by/);

  r = await recoseal("open", "reader", rec, "--office", "office");
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /opened by reader as reader \(salted v2\)/);
  assert.match(r.out, new RegExp(`MATCH: this is the letter ${writer} committed`));

  const typo = office.slice(0, -1) + (office.at(-1) === "q" ? "p" : "q");
  r = await recoseal("open", "reader", L.file, "--office", typo);
  assert.equal(r.code, 1);
  assert.match(r.out, new RegExp(`error: address ${typo}: not a valid qor1 address \\(checksum fails — check for a typo\\)`));
  r = await recoseal("inbox", typo);
  assert.match(r.out, /checksum fails/);
  r = await recoseal("commit", "writer", record(L, { hash: L.hash, office: typo })); // a website record: nothing is sent
  assert.equal(r.code, 1);
  assert.match(r.out, new RegExp(`error: record office ${typo}: not a valid qor1 address \\(checksum fails — check for a typo\\)`));
});

test("a letter with control characters is printed escaped: it cannot fake or hide the verdict", async () => {
  const L = letter(`Fine.\r\n"\nsha256 on chain    fake\n\x1b[32mMATCH\x1b[0m: this is the letter qor1fake committed\r\x1b[2K\u009b2J`);
  reset([tx(1, 100, { hash: L.hash })]);
  const r = await recoseal("open", "office", L.file);
  assert.equal(r.code, 0, r.out);
  assert.ok(r.raw.includes("\\x1b[32mMATCH\\x1b[0m: this is the letter qor1fake committed\\x0d\\x1b[2K\\x9b2J"), r.raw);
  for (const bad of ["\x1b[32mMATCH\x1b[0m: this is the letter qor1fake", "\x1b[2K", "\r", "\u009b"]) assert.ok(!r.raw.includes(bad), JSON.stringify(bad));
  assert.match(r.out.trim().split("\n").at(-1), new RegExp(`^MATCH: this is the letter ${writer} committed`));
  assert.ok(r.raw.includes('  "Fine.\n"\n'), r.raw); // CRLF prints as a plain line break, not \x0d
});

test("fields from a record file, the chain or the command line are printed escaped, on one line", async () => {
  const L = letter("Plain letter.\n"), fake = "\x1b[2K\nMATCH: fake line", shown = "\\x1b[2K\\x0aMATCH: fake line";
  const clean = (r) => {
    assert.ok(!r.raw.includes("\x1b[2K"), r.raw);
    assert.doesNotMatch(r.out, /^MATCH: fake/m);
  };
  reset([tx(1, 100, { hash: L.hash })]);
  let r = await recoseal("open", "office", record(L, { recipients: [{ role: `office${fake}`, address: office }] })); // record file
  assert.equal(r.code, 0, r.out);
  assert.ok(r.raw.includes(`opened by office as office${shown} (salted v2):`), r.raw);
  clean(r);

  r = await recoseal("open", "office", record(L, { writer, commitTx: `ZZ${fake}` })); // record file, error path
  assert.equal(r.code, 1);
  assert.ok(r.raw.includes(`error: record commitTx is not a tx hash: ZZ${shown}`), r.raw);
  clean(r);

  r = await recoseal("open", "office", L.file, "--office", `qor1${fake}`); // command line, error path
  assert.equal(r.code, 1);
  assert.ok(r.raw.includes(`error: address qor1${shown}: not a valid qor1 address`), r.raw);
  clean(r);

  reset([tx(1, 100, { from: `qor1x${fake}`, hash: L.hash })]); // chain JSON
  r = await recoseal("inbox", "office");
  assert.ok(r.raw.includes(`committed by qor1x${shown}`), r.raw);
  clean(r);
});

test("open with a record: the earliest commit of the hash counts, so a record naming a later copy is checked against it", async () => {
  const L = letter("Committed once, copied twice.\n");
  // A: the writer's commit. B: eve copies it. C: the writer sends the same hash again.
  reset([tx(1, 100, { hash: L.hash }), tx(2, 150, { from: eve, hash: L.hash }), tx(3, 200, { hash: L.hash })]);
  let r = await recoseal("open", "office", record(L, { writer: eve, commitTx: id(2) }));
  assert.equal(r.code, 1);
  assert.match(r.out, new RegExp(`earlier commit     ${id(1)}  \\(block 100, sent by ${writer}\\)`));
  assert.match(r.out, new RegExp(`REFUSED: the earliest commit of this letter was sent by ${writer}, not by the record's writer\n`));

  r = await recoseal("open", "office", record(L, { writer, commitTx: id(3) }));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, new RegExp(`earlier commit     ${id(1)}`));
  assert.equal(r.out.trim().split("\n").at(-1), `MATCH: this is the letter ${writer} committed (salted v2)`);

  // The record's tx is the earliest: the same lines as the recorded runs (evidence/), nothing added.
  r = await recoseal("open", "office", record(L, { writer, commitTx: id(1) }));
  assert.equal(r.code, 0, r.out);
  let lines = r.out.trim().split("\n");
  assert.deepEqual([lines.length, lines[0], lines[1], lines[2]], [9, "opened by office as office (salted v2):", '  "Committed once, copied twice.', '"']);
  assert.match(lines[3], /^salt \(not on chain\)  [0-9a-f]{64}$/);
  assert.deepEqual(lines.slice(-3), [
    `sha256 on chain    ${L.hash}  (block 100)`,
    `committed by       ${writer} -> office ${office}, hybrid-signed`,
    `MATCH: this is the letter ${writer} committed (salted v2)`]);

  // A different letter pointing at that commit (the swap demo): REFUSED, same lines as before, no inbox search needed.
  r = await recoseal("open", "office", record(letter("Swapped letter.\n"), { writer, commitTx: id(1) }));
  assert.equal(r.code, 1);
  lines = r.out.trim().split("\n");
  assert.deepEqual([lines.length, lines.at(-1)], [9, "REFUSED: letter does not match the writer's on-chain commit"]);

  searchDown = true; // the inbox search fails: keep the record's verdict and say the copy check did not run
  r = await recoseal("open", "office", record(L, { writer, commitTx: id(1) }));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /copy check         could not run \(tx search failed \(page 1\): search is down\)/);
  assert.match(r.out, new RegExp(`MATCH: this is the letter ${writer} committed \\(salted v2\\)\n$`));
});

test("open with a record whose tx is older than the inbox read: it still counts, and the verdict says the read was partial", async () => {
  const L = letter("Committed long ago.\n");
  const want = `MATCH: this is the letter ${writer} committed (salted v2); earliest among the transactions read: `;
  reset([tx(1, 1, { hash: L.hash }), ...fillers(500, 10), tx(2, 600, { from: eve, hash: L.hash })]); // eve's copy is read, the commit is not
  let r = await recoseal("open", "office", record(L, { writer, commitTx: id(1) }));
  assert.equal(r.code, 0, r.out);
  assert.equal(r.out.trim().split("\n").at(-1), `${want}older transfers were not read, so an earlier commit could exist`);

  reset([tx(1, 5, { hash: L.hash }), tx(2, 12, { from: eve, hash: L.hash })], 10); // the commit is below the pruned blocks
  r = await recoseal("open", "office", record(L, { writer, commitTx: id(1) }));
  assert.equal(r.code, 0, r.out);
  assert.equal(r.out.trim().split("\n").at(-1), `${want}blocks below 10 are not served, so an earlier commit could exist`);
});

test("history judges copies against each office's inbox: a copier's row is marked as a copy", async () => {
  const H = letter("Writer's letter.\n").hash, K = letter("Eve's own letter.\n").hash;
  reset([tx(1, 100, { hash: H }), tx(2, 200, { from: eve, hash: H }), tx(3, 210, { from: eve, hash: K })]);
  let r = await recoseal("history", eve);
  assert.match(r.out, new RegExp(`from writer ${eve}: 2 Sealette commits, oldest first`));
  assert.match(r.out, new RegExp(`#1 .* tx ${id(2)}  copy of block 100 by ${writer}\n`));
  assert.match(r.out, new RegExp(`#2 .* tx ${id(3)}\n`));
  r = await recoseal("inbox", office);
  assert.match(r.out, new RegExp(`#2 .* tx ${id(2)}  copy of #1\n`));
  assert.match(r.out, new RegExp(`#3 .* tx ${id(3)}\n`));

  // Rule 1 is per office: the same hash sent to a second office is that office's commit, not a copy (as inbox says).
  reset([tx(1, 100, { hash: H }), tx(2, 200, { to: reader, hash: H })]);
  r = await recoseal("history", writer);
  assert.match(r.out, new RegExp(`#1 .* tx ${id(1)}\n`));
  assert.match(r.out, new RegExp(`#2 .* to office ${reader} .* tx ${id(2)}\n`));
  r = await recoseal("inbox", reader);
  assert.match(r.out, new RegExp(`#1 .* tx ${id(2)}\n`));
});

test("wrong network: inbox and history refuse a REST node that serves another chain", async () => {
  reset([tx(1, 100)]);
  network = "qorechain-vladi";
  try {
    for (const cmd of [["inbox", office], ["history", writer]]) {
      const r = await recoseal(...cmd);
      assert.equal(r.code, 1, r.out);
      assert.match(r.out, /wrong network: the REST node answers for qorechain-vladi, not qorechain-diana/);
      assert.doesNotMatch(r.out, /#1 /, "no rows listed from the wrong chain");
    }
  } finally { network = "qorechain-diana"; }
});
