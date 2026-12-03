// Browser (apps/web/letter.js) and CLI (letter.mjs) must apply one rule set. Offline. Run: npm test
// The browser module only touches `document` inside $ and say, so its pure functions load in Node.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as web from "../web/letter.js";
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
  // reverse them first would take the later tx of that block as the commit. The CLI reverses in listCommitsWith
  // (tested in letter.test.mjs); apps/web/use.js commitFromSearch does not (browser-side, reported to the web owner).
  assert.equal(cli.pickCommit([...rows].reverse(), B).commit.tx, "SAMEBLOCK");
});
