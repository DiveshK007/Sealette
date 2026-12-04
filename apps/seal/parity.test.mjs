// Browser (apps/web/letter.js) and CLI (letter.mjs) must apply one rule set. Offline. Run: npm test
// The browser module only touches `document` inside $ and say, so its pure functions load in Node.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as web from "../web/letter.js";
import { listCommits } from "../web/rest.js";
import * as cli from "./letter.mjs";

const hexOf = (u) => Buffer.from(u).toString("hex");
const proof = JSON.parse(fs.readFileSync(new URL("../web/proof.json", import.meta.url), "utf8"));
const sample = fs.readFileSync(new URL("./samples/letter.txt", import.meta.url));
const SALT = Buffer.from(proof.commitV2.salt, "hex");
const MAGIC = "SEAL2\x02";

// Both sides parse the same bytes the same way; returns the shared result.
const parseBoth = (bytes) => {
  const w = web.parsePayload(new Uint8Array(bytes)), c = cli.parsePayload(Buffer.from(bytes));
  assert.equal(w.version, c.version);
  assert.equal(hexOf(w.letter), hexOf(c.letter));
  assert.equal(w.salt && hexOf(w.salt), c.salt && hexOf(c.salt));
  return c;
};

test("frameLetter/parsePayload round-trip the same bytes on both sides", () => {
  for (const s of ["To the office.\n", "", "Grüße, café ✓", MAGIC + "x".repeat(40), MAGIC]) {
    const letter = Buffer.from(s);
    const w = web.frameLetter(new Uint8Array(letter), new Uint8Array(SALT)), c = cli.frameLetter(letter, SALT);
    assert.equal(hexOf(w), hexOf(c), `frame of ${JSON.stringify(s)}`);
    const p = parseBoth(c);
    assert.equal(p.version, 2);
    assert.equal(hexOf(p.letter), hexOf(letter)); // a framed letter that itself starts with the magic still round-trips
    assert.equal(hexOf(p.salt), hexOf(SALT));
  }
});

test("unframed letters are v1 on both sides; a raw letter that starts with the magic is read as v2 by both", () => {
  assert.equal(parseBoth(sample).version, 1);
  assert.equal(parseBoth(Buffer.from("")).version, 1);
  assert.equal(parseBoth(Buffer.from(MAGIC + "short")).version, 1); // under 6 + 32 bytes: too short for a frame
  assert.equal(parseBoth(Buffer.from("SEAL2\x03" + "x".repeat(40))).version, 1); // wrong version byte
  // Documented outcome: an UNFRAMED letter starting with "SEAL2\x02" and at least 38 bytes long is read as a v2
  // frame by both sides (its bytes 6..38 become the salt), so as a v1 commit it would not match. Every seal frames
  // the letter, and \x02 is a control character no typed letter starts with, so this only bites hand-made v1 payloads.
  const odd = Buffer.from(MAGIC + "s".repeat(32) + "rest");
  const p = parseBoth(odd);
  assert.equal(p.version, 2);
  assert.equal(p.letter.toString(), "rest");
  assert.equal(parseBoth(Buffer.from(MAGIC + "s".repeat(32))).letter.length, 0); // exactly 38 bytes: v2, empty letter
});

test("CLI frameLetter refuses a salt that is not 32 bytes", () => {
  assert.throws(() => cli.frameLetter(sample, SALT.subarray(0, 31)), /32 bytes/);
  assert.throws(() => cli.frameLetter(sample, Buffer.concat([SALT, Buffer.from([0])])), /32 bytes/);
});

test("browser frameLetter refuses a salt that is not 32 bytes", () => {
  assert.throws(() => web.frameLetter(new Uint8Array(sample), new Uint8Array(31)));
});

test("commitment agrees and equals the real v1 and v2 commits (proof.json)", async () => {
  for (const [bytes, want] of [[sample, proof.commit.sha256], [cli.frameLetter(sample, SALT), proof.commitV2.sha256]]) {
    assert.equal(cli.commitmentFor(cli.parsePayload(bytes)), want);
    assert.equal(await web.commitmentOf(web.parsePayload(new Uint8Array(bytes))), want);
  }
  assert.notEqual(proof.commit.sha256, proof.commitV2.sha256);
});

test("memo parsing: memoHash (browser) and hashFromMemo (CLI) agree on valid and invalid memos", () => {
  const h = proof.commitV2.sha256;
  const cases = [
    [`recoseal-letter-v1:${h}`, h],
    [`recoseal-letter-v1:${proof.commit.sha256}`, proof.commit.sha256],
    [`recoseal-letter-v1:${h.toUpperCase()}`, null],
    [`recoseal-letter-v1:${h} `, null],
    [` recoseal-letter-v1:${h}`, null],
    [`recoseal-letter-v1:${h}\n`, null],
    [`recoseal-letter-v1:${h.slice(1)}`, null],
    [`recoseal-letter-v1:${h}0`, null],
    [`recoseal-letter-v1:${h.slice(0, 63)}g`, null],
    [`recoseal-letter-v2:${h}`, null],
    [`qday-note:${h}`, null],
    [`recoseal-letter-v1 ${h}`, null],
    ["recoseal-letter-v1:", null],
    ["", null], [undefined, null], [null, null], [42, null],
  ];
  for (const [memo, want] of cases) {
    assert.equal(web.memoHash(memo), want, `browser ${JSON.stringify(memo)}`);
    assert.equal(cli.hashFromMemo(memo), want, `CLI ${JSON.stringify(memo)}`);
  }
});

// Test data shaped like the REST answer (not real txs except where proof.json values are used).
const SEND = { "@type": "/cosmos.bank.v1beta1.MsgSend", from_address: proof.commitV2.writer, to_address: proof.commitV2.office };
const HYBRID = [{ "@type": "/qorechain.pqc.v1.PQCHybridSignature" }];
const response = ({ messages = [SEND], ext = HYBRID, memo = `recoseal-letter-v1:${proof.commitV2.sha256}`, code = 0, height = "11218377", txhash = proof.commitV2.tx } = {}) =>
  ({ code, height, timestamp: "2026-12-03T17:38:05Z", txhash, tx: { body: { messages, memo, extension_options: ext } } });
const fixtures = {
  good: response(),
  nonHybrid: response({ ext: [] }),
  otherExtension: response({ ext: [{ "@type": "/cosmos.tx.v1beta1.Other" }] }),
  multiMessage: response({ messages: [SEND, SEND] }),
  noMessages: response({ messages: [] }),
  nonMsgSend: response({ messages: [{ ...SEND, "@type": "/cosmos.authz.v1beta1.MsgExec" }] }),
  failed: response({ code: 5 }),
  badMemo: response({ memo: `recoseal-letter-v1:${proof.commitV2.sha256.toUpperCase()}` }),
  noMemo: response({ memo: "" }),
};

test("commitFacts agrees on fixtures (hybrid, non-hybrid, multi-message, non-MsgSend, failed)", () => {
  for (const [name, r] of Object.entries(fixtures)) {
    const tx = { tx: r.tx, tx_response: r };
    assert.deepEqual(web.commitFacts(tx), cli.commitFacts(tx), name);
  }
  for (const odd of [null, undefined, {}, { tx: {} }, { tx_response: { code: 0 } }]) assert.deepEqual(web.commitFacts(odd), cli.commitFacts(odd));
  assert.deepEqual(cli.commitFacts({ tx: fixtures.good.tx, tx_response: fixtures.good }),
    { ok: true, msgSend: true, hybrid: true, from: proof.commitV2.writer, to: proof.commitV2.office, hash: proof.commitV2.sha256, height: "11218377" });
});

test("commitFromResponse/isCommit agree; only the good fixture is a commit", () => {
  for (const [name, r] of Object.entries(fixtures)) {
    const w = web.commitFromResponse(r), c = cli.commitFromResponse(r);
    assert.deepEqual(w, c, name);
    assert.equal(web.isCommit(w), cli.isCommit(c), name);
    assert.equal(cli.isCommit(c), name === "good", name);
  }
  assert.deepEqual(web.commitFromResponse(null), cli.commitFromResponse(null));
  assert.equal(cli.isCommit(cli.commitFromResponse(null)), false);
  assert.equal(cli.commitFromResponse(fixtures.good).tx, proof.commitV2.tx);
  assert.equal(cli.commitFromResponse(fixtures.good).time, "2026-12-03T17:38:05Z");
});

test("earliest commit: pickCommit (CLI) picks what earliestFirst (browser) puts first", () => {
  const A = proof.commit.sha256, B = proof.commitV2.sha256;
  const row = (txhash, height, more) => cli.commitFromResponse(response({ txhash, height, ...more }));
  const rows = [ // oldest first, as the CLI reads them
    row("NOHYBRID", "9", { ext: [], memo: `recoseal-letter-v1:${A}` }),
    row("V1", "11155919", { memo: `recoseal-letter-v1:${A}` }),
    row("V2", "11218377"),
    row("SAMEBLOCK", "11218377"),
    row("COPY_V1", "11218400", { memo: `recoseal-letter-v1:${A}` }),
    row("FAILED_EARLY", "5", { code: 5 }),
    row("COPY_V2", "99999999"),
  ];
  for (const order of [rows, [...rows].reverse()]) {
    assert.deepEqual(cli.earliestFirst(order).map((r) => r.tx), web.earliestFirst(order).map((r) => r.tx));
    for (const h of [A, B, "00".repeat(32)]) {
      const [first = null, ...rest] = web.earliestFirst(order.filter(web.isCommit).filter((r) => r.hash === h));
      assert.deepEqual(cli.pickCommit(order, h), { commit: first, copies: rest });
    }
  }
  assert.equal(cli.pickCommit(rows, A).commit.tx, "V1");
  assert.deepEqual(cli.pickCommit(rows, A).copies.map((r) => r.tx), ["COPY_V1"]);
  assert.equal(cli.pickCommit(rows, B).commit.tx, "V2");
  assert.deepEqual(cli.pickCommit(rows, B).copies.map((r) => r.tx), ["SAMEBLOCK", "COPY_V2"]);
  // Same block: the input order decides on both sides. Search results are newest first, so a caller that does not
  // reverse them first would take the later tx of that block as the commit. The CLI reverses in listCommitsWith;
  // web callers reverse the rows of listCommits (newest first) before earliestFirst. Both checked below.
  assert.equal(cli.pickCommit([...rows].reverse(), B).commit.tx, "SAMEBLOCK");
});

// A test node shaped like the live one (and the e2e stub): query transfer.recipient|message.sender [AND tx.height>=N],
// page= and limit=; ORDER_BY_DESC is newest first with the later txs of a block first; a page past the end answers 500;
// pruned history (below) answers 500 "lowest height is N" until the query has tx.height>=N. chain: oldest first.
const testNode = (chain, below = null, network = "qorechain-diana") => (url) => {
  const u = new URL(url, "http://node");
  if (u.pathname === "/cosmos/base/tendermint/v1beta1/node_info") return [200, { default_node_info: { network } }];
  const m = /^(transfer\.recipient|message\.sender)='([^']+)'(?: AND tx\.height>=(\d+))?$/.exec(u.searchParams.get("query"));
  const from = Number(m[3] ?? 0);
  const all = chain.filter((r) => r.tx.body.messages[0][m[1] === "message.sender" ? "from_address" : "to_address"] === m[2]);
  if (below && from < below && all.some((r) => Number(r.height) < below)) return [500, { code: 13, message: `height ${below - 1} is not available, lowest height is ${below}` }];
  const hit = all.filter((r) => Number(r.height) >= from).sort((a, b) => Number(a.height) - Number(b.height)); // stable: chain order in a block
  if (u.searchParams.get("order_by") === "ORDER_BY_DESC") hit.reverse();
  const limit = Number(u.searchParams.get("limit")), page = Number(u.searchParams.get("page"));
  if (page > Math.max(1, Math.ceil(hit.length / limit))) return [500, { code: 13, message: "failed to search for txs: page should be within range" }];
  return [200, { tx_responses: hit.slice((page - 1) * limit, page * limit), total: String(hit.length) }];
};
// Run one read through both implementations, each on a fresh node from make(); record every answer's status.
async function bothRead(make, who, maxPages, limit) {
  const cliNode = make(), cliStatus = [];
  const searchOnly = (url) => !String(url).includes("/node_info"); // statuses of the tx searches; the network check is tested on its own
  const c = await cli.listCommitsWith(async (p) => { const [status, body] = cliNode(p); if (searchOnly(p)) cliStatus.push(status); return { ok: status < 300, body }; }, who, maxPages, limit);
  const webNode = make(), webStatus = [], saved = globalThis.fetch;
  globalThis.fetch = async (url) => { const [status, body] = webNode(url); if (searchOnly(url)) webStatus.push(status); return new Response(JSON.stringify(body), { status }); };
  let w;
  try { w = await listCommits({ ...who, maxPages, limit }); } finally { globalThis.fetch = saved; }
  assert.deepEqual(c.commits, [...w.commits].reverse(), "CLI oldest first = web newest first, reversed");
  assert.equal(c.more, w.more);
  assert.equal(c.prunedBelow, w.prunedBelow);
  assert.deepEqual(cliStatus, webStatus, "same answers from the node");
  return { c, w, status: cliStatus };
}

test("listCommits (web, fetch stubbed) and listCommitsWith (CLI) read the same commits from the same node", async () => {
  const O = proof.commitV2.office, W = proof.commitV2.writer, E = "qor1eve", H = proof.commitV2.sha256, G = proof.commit.sha256;
  const tx = (txhash, height, { from = W, to = O, hash = H, ext = HYBRID } = {}) =>
    response({ txhash, height, memo: `recoseal-letter-v1:${hash}`, ext, messages: [{ ...SEND, from_address: from, to_address: to }] });
  // Same-block tie: A then eve's B in block 100. N is not hybrid; X goes to another office; F is eve's later copy.
  const A = tx("A", "100"), B = tx("B", "100", { from: E }), N = tx("N", "90", { ext: [] }), C = tx("C", "150", { hash: G });
  const X = tx("X", "150", { to: "qor1other", hash: G }), F = tx("F", "200", { from: E });
  const chain = [N, A, B, C, X, F];
  let { c, w, status } = await bothRead(() => testNode(chain), { office: O }, 10, 2);
  assert.deepEqual(c.commits.map((r) => r.tx), ["A", "B", "C", "F"]);
  assert.deepEqual(status, [200, 200, 200]); // 5 txs, 2 a page: stops after the short page 3
  assert.equal(cli.pickCommit(c.commits, H).commit.tx, "A"); // same block: A came first on chain, not eve's B
  assert.deepEqual(cli.pickCommit(c.commits, H).copies.map((r) => r.tx), ["B", "F"]);
  assert.equal(web.earliestFirst([...w.commits].reverse().filter((r) => r.hash === H))[0].tx, "A");
  ({ c } = await bothRead(() => testNode(chain), { writer: W }, 10, 2));
  assert.deepEqual(c.commits.map((r) => r.tx), ["A", "C", "X"]); // the writer's only, any office

  // Total a multiple of the limit: no request for the page past the end (it would answer 500 and fail the read).
  ({ c, status } = await bothRead(() => testNode([N, A, B, C]), { office: O }, 10, 2));
  assert.deepEqual(status, [200, 200]);
  assert.equal(c.more, false);

  // Page limit reached: more = true (page 1, newest first, is F and C).
  ({ c } = await bothRead(() => testNode(chain), { office: O }, 1, 2));
  assert.deepEqual([c.commits.map((r) => r.tx), c.more], [["C", "F"], true]);

  // A tx lands between page 1 and page 2, so B is served again on page 2: both list it once.
  const D = tx("D", "300");
  const landing = () => { const live = [A, B, C], read = testNode(live); let n = 0; return (url) => { const out = read(url); if (!String(url).includes("/node_info") && ++n === 1) live.push(D); return out; }; };
  ({ c } = await bothRead(landing, { office: O }, 10, 2));
  assert.deepEqual(c.commits.map((r) => r.tx), ["A", "B", "C"]); // page 1 [C, B], page 2 [B, A]
  assert.equal(c.more, false);

  // Pruned history: the first page answers 500 "lowest height is 120", the read is redone from block 120 up.
  ({ c, status } = await bothRead(() => testNode(chain, 120), { office: O }, 10, 2));
  assert.deepEqual(status, [500, 200]);
  assert.equal(c.prunedBelow, 120);
  assert.deepEqual(c.commits.map((r) => r.tx), ["C", "F"]);
  assert.equal(cli.pickCommit(c.commits, H).commit.tx, "F"); // eve's copy looks first: why a pruned read is never complete

  // Any other error fails the read on both sides (the web tries its second node, which is this stub too).
  await assert.rejects(cli.listCommitsWith(async () => ({ ok: false, body: { message: "boom" } }), { office: O }), /boom/);
  const saved = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ message: "boom" }), { status: 500 });
  try { await assert.rejects(listCommits({ office: O }), /boom/); } finally { globalThis.fetch = saved; }
});

test("wrong network: web listCommits and CLI listCommitsWith both refuse a node that serves another chain (test data)", async () => {
  const node = testNode([], null, "qorechain-vladi");
  await assert.rejects(cli.listCommitsWith(async (p) => { const [status, body] = node(p); return { ok: status < 300, body }; }, { office: "qor1office" }),
    /^Error: wrong network: the REST node answers for qorechain-vladi, not qorechain-diana$/);
  const saved = globalThis.fetch;
  globalThis.fetch = async (url) => { const [status, body] = node(url); return new Response(JSON.stringify(body), { status }); };
  try { await assert.rejects(listCommits({ office: "qor1office" }), /^Error: wrong network: the REST node answers for qorechain-vladi, not qorechain-diana$/); }
  finally { globalThis.fetch = saved; }
});
