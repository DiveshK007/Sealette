// The cryptographic contract Sealette claims, one test per claim, offline (no key, no faucet, no network).
// The values come from the recorded runs: docs/claims.json (memos, re-read on chain in CI) and the public samples.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { generateSealKeys, seal, open } from "@qorechain/qoreseal";
import { PURPOSE, FRAME_MAGIC, SALT_BYTES, sha256hex, commitV2, frameLetter, parsePayload, commitmentFor, matchLetter, hashFromMemo } from "./letter.mjs";

const chainId = "qorechain-diana";
const claims = JSON.parse(fs.readFileSync(new URL("../../docs/claims.json", import.meta.url), "utf8"));
const [V1, V2] = claims.commits.map((c) => hashFromMemo(c.memo));
const LETTER = fs.readFileSync(new URL("./samples/letter.txt", import.meta.url));
const SWAPPED = fs.readFileSync(new URL("./samples/swapped.txt", import.meta.url));
// The public sample letter's salt, printed when the office opened the v2 letter (evidence/m3-salted/run.txt).
const SAMPLE_SALT = Buffer.from("4900b18800ba9dde1d89d949194ef1de6258499ad263f557a4b7284c8f083055", "hex");
const tryOpen = (envelope, keys, purpose = PURPOSE, chain = chainId) => { try { return open({ chainId: chain, purpose, envelope, keys }); } catch { return null; } };

test("v1 commitment is sha256(letter); v2 is sha256(salt || letter); they differ for the same letter", () => {
  assert.equal(sha256hex(LETTER), V1, "the recorded v1 memo is sha256 of samples/letter.txt");
  assert.equal(commitV2(SAMPLE_SALT, LETTER), V2, "the recorded v2 memo is sha256(salt || samples/letter.txt)");
  assert.equal(commitV2(SAMPLE_SALT, LETTER), sha256hex(Buffer.concat([SAMPLE_SALT, LETTER])));
  assert.notEqual(V1, V2);
  assert.throws(() => commitV2(SAMPLE_SALT.subarray(1), LETTER), /32 bytes/, "a salt must be 32 bytes");
});

test("matchLetter: the recorded commits accept the sample letter and refuse the swapped one", () => {
  assert.deepEqual(matchLetter(LETTER, V1), { ok: true, version: 1 });
  assert.deepEqual(matchLetter(SWAPPED, V1), { ok: false, version: null });
  assert.deepEqual(matchLetter(LETTER, V2, SAMPLE_SALT), { ok: true, version: 2 });
  assert.deepEqual(matchLetter(SWAPPED, V2, SAMPLE_SALT), { ok: false, version: null });
  assert.equal(matchLetter(LETTER, V2).ok, false, "without its salt a v2 commit cannot be matched by guessing the letter");
  assert.equal(matchLetter(LETTER, V2, Buffer.alloc(32, 1)).ok, false, "a wrong salt does not match");
});

test("envelope frame SEAL2\\x02 || salt || letter parses back exactly; anything else is read as an unsalted v1 letter", () => {
  assert.deepEqual([...FRAME_MAGIC], [0x53, 0x45, 0x41, 0x4c, 0x32, 0x02]);
  const framed = frameLetter(LETTER, SAMPLE_SALT);
  assert.equal(framed.length, FRAME_MAGIC.length + SALT_BYTES + LETTER.length);
  const p = parsePayload(framed);
  assert.equal(p.version, 2);
  assert.deepEqual(p.salt, SAMPLE_SALT);
  assert.deepEqual(p.letter, LETTER);
  assert.equal(commitmentFor(p), V2);
  // A frame cut short of magic + salt is not taken as v2 (it is just bytes, so its v1 hash is checked and fails).
  const cut = framed.subarray(0, FRAME_MAGIC.length + SALT_BYTES - 1);
  assert.equal(parsePayload(cut).version, 1);
  assert.notEqual(commitmentFor(parsePayload(cut)), V2);
  // A raw letter is v1 and its commitment is the recorded v1 memo.
  assert.equal(commitmentFor(parsePayload(LETTER)), V1);
});

test("a truncated or mutated envelope does not open (every position class), the intact one does", () => {
  const office = generateSealKeys();
  const env = seal({ chainId, purpose: PURPOSE, recipients: [office], plaintext: frameLetter(LETTER, SAMPLE_SALT) });
  assert.deepEqual(Buffer.from(tryOpen(env, office)), frameLetter(LETTER, SAMPLE_SALT));
  for (const cut of [1, 16, Math.floor(env.length / 2), env.length - 1]) assert.equal(tryOpen(env.subarray(0, cut), office), null, `truncated to ${cut} bytes`);
  for (const at of [0, 8, 64, Math.floor(env.length / 2), env.length - 20, env.length - 1]) {
    const m = env.slice(); m[at] ^= 0x01;
    assert.equal(tryOpen(m, office), null, `one bit flipped at byte ${at}`);
  }
  assert.equal(tryOpen(Buffer.concat([env, Buffer.from([0])]), office), null, "an extra trailing byte");
});

test("one envelope, three readers: office, candidate and recovery key each open it and MATCH; Eve cannot; a flipped bit opens for no one", () => {
  const [office, candidate, recovery, eve] = [generateSealKeys(), generateSealKeys(), generateSealKeys(), generateSealKeys()];
  const env = seal({ chainId, purpose: PURPOSE, recipients: [office, candidate, recovery], plaintext: frameLetter(LETTER, SAMPLE_SALT) });
  for (const [who, keys] of [["office", office], ["candidate", candidate], ["recovery key", recovery]]) {
    const pt = tryOpen(env, keys);
    assert.ok(pt, `${who} opens it`);
    assert.equal(commitmentFor(parsePayload(pt)), V2, `${who}: MATCH with the recorded v2 commitment`);
  }
  assert.equal(tryOpen(env, eve), null, "Eve: CANNOT OPEN");
  const m = env.slice(); m[m.length - 20] ^= 0x01;
  for (const keys of [office, candidate, recovery]) assert.equal(tryOpen(m, keys), null, "tampered: no reader can open it");
});

test("purpose and chain are bound in: a workshop note purpose or another chain id does not open the letter", () => {
  const office = generateSealKeys();
  const env = seal({ chainId, purpose: PURPOSE, recipients: [office], plaintext: frameLetter(LETTER, SAMPLE_SALT) });
  assert.ok(tryOpen(env, office));
  assert.equal(tryOpen(env, office, "qday-note"), null, "wrong purpose");
  assert.equal(tryOpen(env, office, PURPOSE, "qorechain-vladi"), null, "another chain id (mainnet)");
});
