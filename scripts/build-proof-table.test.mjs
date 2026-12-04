// The proof table builder: escaping, explorer links, markers, and that the committed files match the data.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { markdown, html, inject } from "./build-proof-table.mjs";

const TX = "0BC229633F85AD5432386D6BEE9DC2DB612D49E5FD1422DF7068900DCFA328E0";
const table = { groups: [{ title: "G <1>", rows: [
  { check: "a & b", command: "cd x && npm test", tx: TX, expected: "MATCH", detail: "d|e", where: "evidence/m2-recoseal/run.txt" },
  { check: "c", command: "node y", tx: null, expected: "REFUSED", detail: "f", where: "your terminal" },
] }] };

test("html escapes text, links txs to the testnet explorer, colours the verdict", () => {
  const h = html(table);
  assert.ok(h.includes("a &amp; b") && h.includes("cd x &amp;&amp; npm test") && h.includes("G &lt;1&gt;"));
  assert.ok(h.includes(`href="https://explore.qore.network/tx/${TX}?network=testnet"`));
  assert.ok(h.includes('<span class="res-MATCH">MATCH</span>') && h.includes('<span class="res-REFUSED">REFUSED</span>'));
  assert.ok(h.includes("<code>evidence/<wbr>m2-recoseal/<wbr>run.txt</code>") && h.includes(`<td data-label="Where">your terminal</td>`));
});

test("markdown escapes pipes and keeps one row per check", () => {
  const m = markdown(table);
  assert.ok(m.includes("d\\|e") && m.includes(`(https://explore.qore.network/tx/${TX}?network=testnet)`));
  assert.equal(m.split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Check") && !l.startsWith("| ---")).length, 2);
});

test("inject replaces only what is between the markers, and refuses a file without them", () => {
  const s = "head\n<!-- proof-table:start -->\nold\n<!-- proof-table:end -->\ntail";
  assert.equal(inject(s, "new"), "head\n<!-- proof-table:start -->\nnew\n<!-- proof-table:end -->\ntail");
  assert.throws(() => inject("no markers", "x"), /markers missing/);
});

test("JUDGE.md, /judges and /proof match docs/proof-table.json", () => {
  execFileSync(process.execPath, [new URL("./build-proof-table.mjs", import.meta.url).pathname, "--check"], { stdio: "pipe" });
});
