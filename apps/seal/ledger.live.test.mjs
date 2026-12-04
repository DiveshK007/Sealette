// Live: the tx search finds the real Sealette commits on qorechain-diana, from the office's side and the writer's side,
// in both the CLI reader (listCommitsWith) and the web reader (listCommits), and leaves out the plain funding transfer
// bob also received. Skipped with the reason when the public API is unreachable (CI runs it; verify-claims fails CI
// if the chain cannot be read, so nothing is silently unchecked there).
import test from "node:test";
import assert from "node:assert/strict";
import { listCommitsWith, hashFromMemo } from "./letter.mjs";
import { listCommits } from "../web/rest.js";

const REST = "https://api-testnet.qore.host";
const BOB = "qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d", ALICE = "qor1eqyqrsettaa7pqtlef72wnqmkpq9mzvy0t5zfv";
const V1 = { tx: "0BC229633F85AD5432386D6BEE9DC2DB612D49E5FD1422DF7068900DCFA328E0", hash: "1225bf084296eda983ea02ba0ead8d320e8a0f3cd5a5ae926bd41a663f59f565" };
const V2 = { tx: "A4F28EEAF8378381657FC92EC6EC494260EE58AED58696F5122E226E7A0EBBDE", hash: "0a293e915e0b6f1817a7b9d6e452cb9e1a3e3517d06da77c1212ff3dab7bed9d" };
const FUNDING = "4237C50B8C9A"; // seal.mjs fund alice bob 3 (evidence/m1-workshop/run.txt): a transfer to bob, not a letter

const get = async (p) => { const r = await fetch(REST + p, { signal: AbortSignal.timeout(15000) }); return { ok: r.ok, body: await r.json().catch(() => ({})) }; };
async function down() {
  try { const r = await fetch(`${REST}/cosmos/base/tendermint/v1beta1/node_info`, { signal: AbortSignal.timeout(8000) }); return r.ok ? null : `HTTP ${r.status}`; }
  catch (e) { return e.cause?.code ?? e.message; }
}

test("live: both real commits are found by office and by writer, in the CLI and the web reader; the funding transfer is not a letter", async (t) => {
  const why = await down();
  if (why) return t.skip(`public testnet API unreachable from this network (${why}); this check runs in CI`);
  for (const [label, read] of [["CLI", (who) => listCommitsWith(get, who, 10, 50)], ["web", (who) => listCommits({ ...who, maxPages: 10 })]]) {
    for (const who of [{ office: BOB }, { writer: ALICE }]) {
      const { commits } = await read(who);
      const byTx = Object.fromEntries(commits.map((c) => [c.tx, c]));
      for (const want of [V1, V2]) {
        assert.ok(byTx[want.tx], `${label} ${JSON.stringify(who)}: finds ${want.tx.slice(0, 10)}…`);
        assert.equal(byTx[want.tx].hash, want.hash, `${label}: memo hash of ${want.tx.slice(0, 10)}… parses to the recorded commitment`);
        assert.ok(byTx[want.tx].hybrid && byTx[want.tx].from === ALICE && byTx[want.tx].to === BOB);
      }
      assert.ok(!commits.some((c) => c.tx.startsWith(FUNDING)), `${label}: the funding transfer to bob is not listed as a letter`);
    }
  }
});

test("memo parsing reads both commitment forms the same way (v1 sha256(letter), v2 sha256(salt || letter))", () => {
  for (const c of [V1, V2]) assert.equal(hashFromMemo(`recoseal-letter-v1:${c.hash}`), c.hash);
});
