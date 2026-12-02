// Offline tests: hash helper, memo format, purpose binding. Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { generateSealKeys, seal, open } from "@qorechain/qoreseal";
import { PURPOSE, sha256hex, memoFor, hashFromMemo } from "./letter.mjs";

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

test("letter opens with the right purpose and key only", () => {
  const office = generateSealKeys(), eve = generateSealKeys();
  const envelope = seal({ chainId, purpose: PURPOSE, recipients: [office], plaintext: letter });
  assert.deepEqual(open({ chainId, purpose: PURPOSE, envelope, keys: office }), letter);
  assert.throws(() => open({ chainId, purpose: "qday-note", envelope, keys: office }));
  assert.throws(() => open({ chainId, purpose: PURPOSE, envelope, keys: eve }));
  assert.throws(() => open({ chainId: "qorechain-vladi", purpose: PURPOSE, envelope, keys: office }));
});
