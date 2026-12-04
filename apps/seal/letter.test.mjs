// Offline tests: hash helper, memo format, purpose binding. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { generateSealKeys, seal, open } from "@qorechain/qoreseal";
import { PURPOSE, sha256hex, memoFor, hashFromMemo, commitV2, frameLetter, parsePayload, commitmentFor, matchLetter, pickCommit, searchPath, listCommitsWith, printable, printableLines, parsePrintable } from "./letter.mjs";

const chainId = "qorechain-diana";
const letter = new TextEncoder().encode("Dear admissions office, I recommend A. Student.");

test("sha256 is stable and known", () => {
  assert.equal(sha256hex(new TextEncoder().encode("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.notEqual(sha256hex(letter), sha256hex(new TextEncoder().encode("Dear admissions office, I recommend B. Student.")));
});

test("memo round-trips and rejects junk", () => {
  const h = sha256hex(letter);
  assert.equal(hashFromMemo(memoFor(h)), h);
  assert.equal(hashFromMemo(`qday-note:${h}`), null);
  assert.equal(hashFromMemo(`${PURPOSE}:${h}x`), null);
});

test("salted commitment hides a short letter and the old hash still matches", () => {
  const letter = Buffer.from("yes");
  const salt = Buffer.alloc(32, 0x11);
  const blinded = commitV2(salt, letter);
  assert.equal(blinded, sha256hex(Buffer.concat([salt, letter])));
  assert.notEqual(blinded, sha256hex(letter));
  for (const guess of ["yes", "no", "a", "I recommend A. Student"]) {
    assert.notEqual(sha256hex(guess), blinded);
    assert.equal(matchLetter(Buffer.from(guess), blinded).ok, false);
  }
  assert.deepEqual(matchLetter(letter, blinded, salt), { ok: true, version: 2 });
  assert.deepEqual(matchLetter(letter, sha256hex(letter)), { ok: true, version: 1 });
  assert.equal(matchLetter(letter, blinded, Buffer.alloc(32, 0x22)).ok, false);
  assert.equal(memoFor(blinded).startsWith("recoseal-letter-v1:"), true);
});

test("v2 frame round-trips and a raw letter stays v1", () => {
  const letter = Buffer.from("To the office.\n");
  const salt = Buffer.alloc(32, 9);
  const parsed = parsePayload(frameLetter(letter, salt));
  assert.equal(parsed.version, 2);
  assert.equal(Buffer.compare(parsed.letter, letter), 0);
  assert.equal(Buffer.compare(parsed.salt, salt), 0);
  assert.equal(commitmentFor(parsed), commitV2(salt, letter));
  const raw = parsePayload(letter);
  assert.equal(raw.version, 1);
  assert.equal(commitmentFor(raw), sha256hex(letter));
});

test("framed payload opens only for the office and only with the right purpose", () => {
  const office = generateSealKeys(), eve = generateSealKeys();
  const letter = new TextEncoder().encode("short recommendation");
  const salt = Buffer.alloc(32, 4);
  const envelope = seal({ chainId, purpose: PURPOSE, recipients: [office], plaintext: frameLetter(letter, salt) });
  const parsed = parsePayload(open({ chainId, purpose: PURPOSE, envelope, keys: office }));
  assert.equal(parsed.version, 2);
  assert.deepEqual(parsed.letter, Buffer.from(letter));
  assert.equal(matchLetter(letter, commitmentFor(parsed), parsed.salt).ok, true);
  assert.throws(() => open({ chainId, purpose: "qday-note", envelope, keys: office }));
  assert.throws(() => open({ chainId, purpose: PURPOSE, envelope, keys: eve }));
});

test("letter opens with the right purpose and key only", () => {
  const office = generateSealKeys(), eve = generateSealKeys();
  const envelope = seal({ chainId, purpose: PURPOSE, recipients: [office], plaintext: letter });
  assert.deepEqual(open({ chainId, purpose: PURPOSE, envelope, keys: office }), letter);
  assert.throws(() => open({ chainId, purpose: "qday-note", envelope, keys: office }));
  assert.throws(() => open({ chainId, purpose: PURPOSE, envelope, keys: eve }));
  assert.throws(() => open({ chainId: "qorechain-vladi", purpose: PURPOSE, envelope, keys: office }));
});

test("seal args: office first, --also and --recovery", async () => {
  const { parseSealArgs } = await import("./letter.mjs");
  assert.deepEqual(parseSealArgs(["alice", "bob", "l.txt", "--also", "cand,qor1x", "--recovery", "vault"]),
    { positional: ["alice", "bob", "l.txt"], also: ["cand", "qor1x"], recovery: "vault" });
  assert.throws(() => parseSealArgs(["alice", "bob", "l.txt", "--recovery"]), /needs a name/);
  assert.throws(() => parseSealArgs(["--also", "--recovery", "x"]), /needs a name/);
});

test("one letter, three readers: office, candidate and recovery open it; eve cannot", () => {
  const [office, candidate, recovery, eve] = [generateSealKeys(), generateSealKeys(), generateSealKeys(), generateSealKeys()];
  const salt = Buffer.alloc(32, 7);
  const env = seal({ chainId, purpose: PURPOSE, recipients: [office, candidate, recovery], plaintext: frameLetter(letter, salt) });
  for (const keys of [office, candidate, recovery]) {
    const parsed = parsePayload(open({ chainId, purpose: PURPOSE, envelope: env, keys }));
    assert.equal(commitmentFor(parsed), commitV2(salt, letter));
  }
  assert.throws(() => open({ chainId, purpose: PURPOSE, envelope: env, keys: eve }));
});

test("open-key file round-trips to the same keys and refuses junk", async () => {
  const { sealKeysFromSeed } = await import("@qorechain/qoreseal");
  const { openKeyJson, seedsFromOpenKey } = await import("./letter.mjs");
  const seed = Buffer.alloc(32, 3);
  const file = JSON.parse(JSON.stringify(openKeyJson({ chainId, address: "qor1test", seeds: [seed] })));
  assert.equal(file.mnemonic, undefined);
  const keys = sealKeysFromSeed(seedsFromOpenKey(file, chainId)[0]);
  const env = seal({ chainId, purpose: PURPOSE, recipients: [keys], plaintext: letter });
  assert.deepEqual(Buffer.from(open({ chainId, purpose: PURPOSE, envelope: env, keys })), Buffer.from(letter));
  assert.throws(() => seedsFromOpenKey({ ...file, chainId: "qorechain-vladi" }, chainId), /not qorechain-diana/);
  assert.throws(() => seedsFromOpenKey({ ...file, type: "x" }, chainId), /not a sealette/);
  assert.throws(() => seedsFromOpenKey({ ...file, seeds: ["zz"] }, chainId), /64 hex/);
});

test("commitFacts needs one MsgSend with the hybrid layer (test data, not a real tx)", async () => {
  const { commitFacts } = await import("./letter.mjs");
  const H = "ab".repeat(32);
  const tx = (body) => ({ tx: { body: { memo: `${PURPOSE}:${H}`, ...body } }, tx_response: { code: 0, height: "7" } });
  const send = { "@type": "/cosmos.bank.v1beta1.MsgSend", from_address: "qor1a", to_address: "qor1b" };
  const hybrid = [{ "@type": "/qorechain.pqc.v1.PQCHybridSignature" }];
  const good = commitFacts(tx({ messages: [send], extension_options: hybrid }));
  assert.deepEqual(good, { ok: true, msgSend: true, hybrid: true, from: "qor1a", to: "qor1b", hash: H, height: "7" });
  assert.equal(commitFacts(tx({ messages: [send] })).hybrid, false);
  assert.equal(commitFacts(tx({ messages: [send, send], extension_options: hybrid })).msgSend, false);
  assert.equal(commitFacts(tx({ messages: [{ ...send, "@type": "/cosmos.authz.v1beta1.MsgExec" }], extension_options: hybrid })).msgSend, false);
  assert.equal(commitFacts(null).ok, false);
});

test("pickCommit: earliest block is the commit, later txs with the same hash are copies (test data)", () => {
  const H = "ab".repeat(32), G = "cd".repeat(32);
  const row = (tx, height, more = {}) => ({ tx, height, hash: H, ok: true, msgSend: true, hybrid: true, from: "qor1a", to: "qor1b", ...more });
  const rows = [row("LATE", "300"), row("FIRST", "100"), row("OTHER", "50", { hash: G }), row("MID", "200"),
    row("NOHYBRID", "10", { hybrid: false }), row("FAILED", "20", { ok: false }), row("TWOMSGS", "30", { msgSend: false })];
  const { commit, copies } = pickCommit(rows, H);
  assert.equal(commit.tx, "FIRST"); // earlier txs that are not hybrid-signed single MsgSends do not count
  assert.deepEqual(copies.map((c) => c.tx), ["MID", "LATE"]);
  assert.equal(pickCommit(rows, G).commit.tx, "OTHER");
  assert.equal(pickCommit([row("A", "100"), row("B", "99")], H).commit.tx, "B"); // blocks compare as numbers
  assert.equal(pickCommit([row("X", "5"), row("Y", "5")], H).commit.tx, "X"); // same block: input order (oldest first)
  assert.deepEqual(pickCommit(rows, "ef".repeat(32)), { commit: null, copies: [] });
  assert.deepEqual(pickCommit([], H), { commit: null, copies: [] });
  assert.equal(rows[0].tx, "LATE"); // input not reordered
});

test("searchPath: encoded query, newest first, page= and limit=", () => {
  const p = searchPath("transfer.recipient='qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d'", 2, 25);
  assert.equal(p, "/cosmos/tx/v1beta1/txs?query=transfer.recipient%3D'qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d'&order_by=ORDER_BY_DESC&page=2&limit=25");
  assert.equal(searchPath("message.sender='qor1x'"), "/cosmos/tx/v1beta1/txs?query=message.sender%3D'qor1x'&order_by=ORDER_BY_DESC&page=1&limit=50");
  const q = new URL(searchPath("a&page=9#x", 1, 5), "http://node").searchParams; // a query cannot add or override params
  assert.equal(q.get("query"), "a&page=9#x");
  assert.deepEqual(q.getAll("page"), ["1"]);
  assert.equal(p.includes("pagination"), false); // the node ignores pagination.*
});

test("listCommitsWith: pages, oldest first, same-block tie, total, more, filters, re-read rows (test data)", async () => {
  const O = "qor1office", W = "qor1writer", H = "ab".repeat(32), G = "cd".repeat(32);
  const tx = (txhash, height, { from = W, to = O, hash = H, ext = [{ "@type": "/qorechain.pqc.v1.PQCHybridSignature" }] } = {}) => ({
    code: 0, height, timestamp: "2026-12-03T17:38:05Z", txhash,
    tx: { body: { memo: `${PURPOSE}:${hash}`, extension_options: ext, messages: [{ "@type": "/cosmos.bank.v1beta1.MsgSend", from_address: from, to_address: to }] } },
  });
  // Served newest first, like the node: block desc, then position in block desc. A page past the end is an error.
  const serve = (pages, total) => {
    const asked = [];
    const get = async (p) => {
      if (p === "/cosmos/base/tendermint/v1beta1/node_info") return { ok: true, body: { default_node_info: { network: "qorechain-diana" } } };
      asked.push(p);
      const page = pages[Number(new URL(p, "http://node").searchParams.get("page")) - 1];
      return page ? { ok: true, body: { tx_responses: page, total: String(total) } } : { ok: false, body: { message: "page past the end" } };
    };
    return { get, asked };
  };
  const F = tx("F", "500", { from: "qor1eve" }), E = tx("E", "400", { ext: [] }), D = tx("D", "300", { to: "qor1other" });
  const C = tx("C", "200"), B = tx("B", "200", { hash: G }), A = tx("A", "100", { hash: G });
  let s = serve([[F, E, D], [C, B, A]], 6);
  let r = await listCommitsWith(s.get, { office: O }, 10, 3);
  assert.deepEqual(s.asked, [searchPath(`transfer.recipient='${O}'`, 1, 3), searchPath(`transfer.recipient='${O}'`, 2, 3)]); // stops at total: no page 3
  assert.deepEqual(r.commits.map((c) => c.tx), ["A", "B", "C", "F"]); // oldest first; non-hybrid E and D to another office dropped
  assert.equal(r.more, false);
  assert.equal(pickCommit(r.commits, G).commit.tx, "A");
  assert.equal(pickCommit(r.commits, H).commit.tx, "C"); // block 200, before eve's copy F in block 500
  assert.deepEqual(pickCommit(r.commits, H).copies.map((c) => c.tx), ["F"]);
  s = serve([[C, B]], 2); // both in block 200; served first means later in the block, so B came first on chain
  r = await listCommitsWith(s.get, { office: O }, 10, 2);
  assert.deepEqual(r.commits.map((c) => c.tx), ["B", "C"]); // same-block tie keeps chain order (needs the reverse)

  s = serve([[F, E, D], [C, B, A]], 6);
  r = await listCommitsWith(s.get, { office: O }, 1, 3);
  assert.equal(s.asked.length, 1);
  assert.equal(r.more, true); // a full page short of total: older txs were not read
  assert.deepEqual(r.commits.map((c) => c.tx), ["F"]);

  s = serve([[F, C], [C, B]], 5); // a new tx landed between the reads, so C comes back on page 2
  r = await listCommitsWith(s.get, { office: O }, 2, 2);
  assert.deepEqual(r.commits.map((c) => c.tx), ["B", "C", "F"]); // read twice, listed once (not a copy of itself)
  assert.equal(r.more, true);

  s = serve([[F, E, D, C]], 4);
  r = await listCommitsWith(s.get, { writer: W }, 10, 50);
  assert.deepEqual(s.asked, [searchPath(`message.sender='${W}'`, 1, 50)]);
  assert.deepEqual(r.commits.map((c) => c.tx), ["C", "D"]); // from the writer only (eve's F dropped), any office
  await assert.rejects(listCommitsWith(async () => ({ ok: false, body: { message: "boom" } }), { office: O }), /could not confirm the node's network: boom/);
  const net = (network) => async (p) => p.endsWith("/node_info") ? { ok: true, body: { default_node_info: { network } } } : { ok: false, body: { message: "boom" } };
  await assert.rejects(listCommitsWith(net("qorechain-diana"), { office: O }), /tx search failed \(page 1\): boom/);
  await assert.rejects(listCommitsWith(net("qorechain-vladi"), { office: O }), /wrong network: the REST node answers for qorechain-vladi, not qorechain-diana/);
});

test("printable: control codes become visible \\xNN; a field stays on one line, a letter keeps \\n and \\t", () => {
  assert.equal(printableLines("Dear office,\n\tA. Student — Grüße ✓"), "Dear office,\n\tA. Student — Grüße ✓");
  assert.equal(printable("Dear office,\n\tA."), "Dear office,\\x0a\\x09A."); // a field cannot start a fake line
  assert.equal(printableLines("one\r\ntwo\r\n"), "one\ntwo\n"); // CRLF letters print clean
  for (const f of [printable, printableLines]) {
    assert.equal(f("\x1b[32mMATCH\x1b[0m\r\x00\x07\x08\x0b\x0c\x7f"), "\\x1b[32mMATCH\\x1b[0m\\x0d\\x00\\x07\\x08\\x0b\\x0c\\x7f"); // a lone \r is escaped
    assert.equal(f("\u009b2J\u0080\u009f\u00a0"), "\\x9b2J\\x80\\x9f\u00a0"); // C1 incl. CSI; U+00A0 is text
    assert.equal(f(null), "null");
  }
  const rec = parsePrintable(JSON.stringify({ office: "qor1abc\x1b[2K", n: 5, list: [{ role: "reader\u009b\nMATCH" }], ok: true }));
  assert.deepEqual(rec, { office: "qor1abc\\x1b[2K", n: 5, list: [{ role: "reader\\x9b\\x0aMATCH" }], ok: true });
});
