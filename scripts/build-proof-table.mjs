// Writes the juror proof table (docs/proof-table.json) into JUDGE.md, apps/web/judges.html and apps/web/proof.html,
// between <!-- proof-table:start --> and <!-- proof-table:end -->, so the three always show the same rows.
//   node scripts/build-proof-table.mjs           rewrite the three files
//   node scripts/build-proof-table.mjs --check   exit 1 if any file is out of date (CI)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const START = "<!-- proof-table:start -->", END = "<!-- proof-table:end -->";
const explorer = (tx) => `https://explore.qore.network/tx/${tx}?network=testnet`;
const short = (tx) => `${tx.slice(0, 10)}…`;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const mdCell = (s) => String(s).replace(/\|/g, "\\|");
const isPath = (s) => /^[\w./-]+$/.test(s); // file paths render as code; prose like "your terminal" does not

export function markdown(table) {
  const out = [];
  for (const g of table.groups) {
    out.push(`**${g.title}**`, "", "| Check | Command | Tx | Expected | Where |", "| --- | --- | --- | --- | --- |");
    for (const r of g.rows) {
      out.push(`| ${mdCell(r.check)} | \`${mdCell(r.command)}\` | ${r.tx ? `[\`${short(r.tx)}\`](${explorer(r.tx)})` : "—"} | **${r.expected}** — ${mdCell(r.detail)} | ${isPath(r.where) ? `\`${r.where}\`` : mdCell(r.where)} |`);
    }
    out.push("");
  }
  return out.join("\n").trimEnd();
}

export function html(table) {
  const rows = table.groups.map((g) => [
    `      <tr class="pt-group"><th colspan="5" scope="colgroup">${esc(g.title)}</th></tr>`,
    ...g.rows.map((r) => `      <tr><td data-label="Check">${esc(r.check)}</td><td data-label="Command"><code>${esc(r.command)}</code></td><td data-label="Tx" class="pt-tx">${r.tx ? `<a class="mono" href="${explorer(r.tx)}">${esc(short(r.tx))}</a>` : "—"}</td><td data-label="Expected" class="res-cell"><span class="res-${r.expected}">${r.expected}</span><br><small>${esc(r.detail)}</small></td><td data-label="Where">${isPath(r.where) ? `<code>${esc(r.where).replace(/\//g, "/<wbr>")}</code>` : esc(r.where)}</td></tr>`),
  ].join("\n")).join("\n");
  return `<div class="scroll"><table class="proof-table">
    <thead><tr><th scope="col">Check</th><th scope="col">Command</th><th scope="col">Tx (testnet)</th><th scope="col">Expected</th><th scope="col">Where</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table></div>`;
}

export function inject(text, body) {
  const a = text.indexOf(START), b = text.indexOf(END);
  if (a < 0 || b < a) throw new Error("proof-table markers missing");
  return `${text.slice(0, a + START.length)}\n${body}\n${text.slice(b)}`;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const table = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/proof-table.json"), "utf8"));
  const targets = [["JUDGE.md", markdown(table)], ["apps/web/judges.html", html(table)], ["apps/web/proof.html", html(table)]];
  let stale = 0;
  for (const [rel, body] of targets) {
    const file = path.join(ROOT, rel), now = fs.readFileSync(file, "utf8"), next = inject(now, body);
    if (now === next) continue;
    if (process.argv.includes("--check")) { console.log(`out of date: ${rel} (run node scripts/build-proof-table.mjs)`); stale++; }
    else { fs.writeFileSync(file, next); console.log(`wrote ${rel}`); }
  }
  if (stale) process.exit(1);
  console.log(process.argv.includes("--check") ? "proof table: JUDGE.md, /judges and /proof match docs/proof-table.json" : "proof table written");
}
