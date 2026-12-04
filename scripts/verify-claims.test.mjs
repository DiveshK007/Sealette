// Offline tests for the claim checker's parsing (the chain checks run in CI: node scripts/verify-claims.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { txHashesIn, allowedTypes } from "./verify-claims.mjs";

const TX = "0BC229633F85AD5432386D6BEE9DC2DB612D49E5FD1422DF7068900DCFA328E0";

test("finds full upper-case tx hashes only", () => {
  const memo = "1225bf084296eda983ea02ba0ead8d320e8a0f3cd5a5ae926bd41a663f59f565";
  assert.deepEqual(txHashesIn(`tx ${TX} memo recoseal-letter-v1:${memo} short 0BC22963… ${TX}`), [TX]);
  assert.deepEqual(txHashesIn(`https://explore.qore.network/tx/${TX}?network=testnet`), [TX]);
  assert.deepEqual(txHashesIn(`${TX}A`), [], "65 hex characters is not a tx hash");
  assert.deepEqual(txHashesIn(memo.toUpperCase().slice(0, 63)), []);
});

test("each recorded command maps to the message types it may send", () => {
  assert.deepEqual(allowedTypes("node seal.mjs fund alice bob 3"), ["MsgSend"]);
  assert.deepEqual(allowedTypes("node seal.mjs rotate alice"), ["MsgRegisterKEMKey"]);
  assert.ok(allowedTypes("node seal.mjs register bob").includes("MsgRegisterKEMKey"));
  assert.deepEqual(allowedTypes("node recoseal.mjs seal alice bob samples/letter.txt --also candidate"), ["MsgSend"]);
  assert.equal(allowedTypes("node recoseal.mjs open bob"), null);
});
