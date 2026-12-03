// Offline tests: hash helper, memo format, purpose binding. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { generateSealKeys, seal, open } from "@qorechain/qoreseal";
import { PURPOSE, sha256hex, memoFor, hashFromMemo, commitV2, frameLetter, parsePayload, commitmentFor, matchLetter } from "./letter.mjs";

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
