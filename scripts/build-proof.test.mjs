import test from "node:test";
import assert from "node:assert/strict";
import { parseRun } from "./build-proof.mjs";

const H = "A".repeat(64), S = "b".repeat(64);
const log = `$ node seal.mjs register alice
1/2 registering...
    done  https://dashboard.qorechain.io/explorer/tx/${H}

$ node recoseal.mjs seal alice bob samples/letter.txt
sha256  ${S}
commit  on chain  https://dashboard.qorechain.io/explorer/tx/${H}

$ node recoseal.mjs open bob
MATCH: this is the letter the writer committed

$ node recoseal.mjs open eve
CANNOT OPEN: eve holds none of the keys

$ node seal.mjs tamper alice
REFUSED: one bit changed

$ node seal.mjs rotate alice
rotating alice: encryption key #0 -> #1
  new ML-KEM-1024 key registered  https://dashboard.qorechain.io/explorer/tx/${H}
  the old card is now refused: the card names a different ML-KEM-1024 key
`;

test("parseRun extracts commands, tx hashes, results, sha256", () => {
  const s = parseRun(log);
  assert.equal(s.length, 6);
  assert.deepEqual(s[0].txs, [H]);
  assert.equal(s[0].result, "SUCCESS");
  assert.equal(s[1].sha256, S);
  assert.deepEqual(s.slice(2).map((x) => x.result), ["MATCH", "REFUSED", "REFUSED", "SUCCESS"]);
  assert.equal(s[2].cmd, "node recoseal.mjs open bob");
});

test("parseV2 takes the v2 hash from the seal and the salt from a MATCH open (test data, not a real run)", async () => {
  const { parseRun, parseV2 } = await import("./build-proof.mjs");
  const H = "ab".repeat(32), S = "cd".repeat(32), TX = "EF".repeat(32);
  const log = [
    "$ node recoseal.mjs seal alice bob samples/letter.txt --also candidate --recovery recovery",
    `commitment  v2 salted  sha256(salt || letter)  ${H}`,
    `commit  on chain  https://dashboard.qorechain.io/explorer/tx/${TX}`,
    "",
    "$ node recoseal.mjs open eve",
    "CANNOT OPEN: eve holds none of the keys this letter was sealed to",
    "",
    "$ node recoseal.mjs open candidate",
    'opened by candidate as reader (salted v2):',
    `salt (not on chain)  ${S}`,
    "MATCH: this is the letter the writer committed (salted v2)",
  ].join("\n");
  const steps = parseRun(log);
  assert.deepEqual(steps.map((s) => s.result), ["SUCCESS", "REFUSED", "MATCH"]);
  assert.deepEqual(parseV2(steps), { tx: TX, sha256: H, salt: S });
  assert.equal(parseV2(parseRun("$ node recoseal.mjs open bob\nMATCH")), null);
});
