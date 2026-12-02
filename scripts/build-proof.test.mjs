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
`;

test("parseRun extracts commands, tx hashes, results, sha256", () => {
  const s = parseRun(log);
  assert.equal(s.length, 5);
  assert.deepEqual(s[0].txs, [H]);
  assert.equal(s[0].result, "SUCCESS");
  assert.equal(s[1].sha256, S);
  assert.deepEqual(s.slice(2).map((x) => x.result), ["MATCH", "REFUSED", "REFUSED"]);
  assert.equal(s[2].cmd, "node recoseal.mjs open bob");
});
