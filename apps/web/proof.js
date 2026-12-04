import { restGet } from "./rest.js";
import { commitFacts } from "./letter.js";
const $ = (id) => document.getElementById(id);
// Tiny DOM helper: all data goes in via textContent.
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const txLink = (hash) => h("a", { href: `https://explore.qore.network/tx/${hash}?network=testnet`, className: "mono", textContent: `${hash.slice(0, 12)}…` });
const getJson = (p) => restGet(p).catch(() => { $("apiwarn").hidden = false; return null; });
const pending = (msg, tag = "Not loaded") => h("p", {}, h("span", { className: "tag pending", textContent: tag }), ` ${msg}`);
const reading = () => h("p", { className: "muted", textContent: "Reading the commit from testnet…" });
$("commit").append(reading()); $("commitV2").append(reading());

function stepsTable(steps) {
  if (!steps.length) return pending("Could not load this run from proof.json — reload, or read the run log in evidence/ in the repo.");
  return h("table", {},
    h("thead", {}, h("tr", {}, h("th", { textContent: "Step" }), h("th", { textContent: "Tx" }), h("th", { textContent: "Result" }))),
    h("tbody", {}, ...steps.map((s) => h("tr", {},
      h("td", {}, h("code", { textContent: s.cmd }), h("details", {}, h("summary", { textContent: "output" }), h("pre", { textContent: s.out }))),
      h("td", {}, ...(s.txs.length ? s.txs.flatMap((t) => [txLink(t), h("br")]) : ["—"])),
      h("td", { className: "res-cell" }, h("span", { className: `res-${s.result}`, textContent: s.result }))))));
}

// Network policy, read live: each [data-k] cell gets the value exactly as the API returned it ("?" if not read).
async function renderPolicy() {
  const [pq, latest] = await Promise.all([getJson("/qorechain/pqc/v1/params"), getJson("/cosmos/base/tendermint/v1beta1/blocks/latest")]);
  const got = { ...pq?.params, height: latest?.block?.header?.height, time: latest?.block?.header?.time };
  for (const dd of document.querySelectorAll("#policy [data-k]")) dd.textContent = got[dd.dataset.k] === undefined ? "?" : String(got[dd.dataset.k]);
  const missing = [...document.querySelectorAll("#policy [data-k]")].some((dd) => dd.textContent === "?");
  if (!pq?.params || !latest?.block?.header) $("policyMsg").textContent = "Could not read the network policy from the testnet API just now. Values marked ? were not read; reload to try again.";
  else if (missing) $("policyMsg").textContent = "The API answered, but some fields marked ? were not in its answer (it may have renamed them).";
}
renderPolicy(); // in parallel with the reads below

const p = await fetch("/proof.json").then((r) => r.json()).catch(() => ({ addresses: {}, m1: [], m2: [] }));
$("generated").textContent = p.generated ? `proof.json generated ${p.generated}` : "";
$("m1").append(stepsTable(p.m1 ?? []));
$("m2").append(stepsTable(p.m2 ?? []));
if (p.m3?.length) { $("m3").append(stepsTable(p.m3)); $("m3-sec").hidden = false; }

// Live re-read of a commit tx: memo, writer -> office, and the hash the run log recorded.
async function renderCommit(el, c, v2) {
  const tx = await getJson(`/cosmos/tx/v1beta1/txs/${c.tx}`);
  // Unreadable is not a mismatch: the API being down says nothing about the recorded run.
  if (!tx) return el.replaceChildren(h("p", {}, "Tx ", txLink(c.tx)),
    pending("Could not read this tx from the testnet API just now; the recorded run is unchanged — reload to try again.", "Not read"));
  const memo = tx.tx?.body?.memo ?? "(could not read)";
  const m = tx.tx?.body?.messages?.[0] ?? {};
  const f = commitFacts(tx);
  const ok = f.ok && f.msgSend && f.hybrid && f.hash === c.sha256 && f.from === c.writer && f.to === c.office;
  el.replaceChildren(
    h("p", {}, "Tx ", txLink(c.tx), ` · block ${tx.tx_response?.height ?? "?"}`),
    h("p", {}, "Memo on chain: ", h("code", { textContent: memo })),
    h("p", {}, "From ", h("code", { textContent: m.from_address ?? "?" }), " to ", h("code", { textContent: m.to_address ?? "?" })),
    v2 && c.salt ? h("p", {}, "Salt of the public sample letter, printed when the office opened it: ", h("code", { textContent: c.salt }), ". A real letter's salt stays in its envelope.") : "",
    h("p", { className: `verdict ${ok ? "ok" : "bad"}`, textContent: !ok ? "Commit does not match the recorded run."
      : v2 ? "Commit matches the salted v2 run: hybrid-signed writer → office, sha256(salt ‖ letter) in the memo. Office, candidate and recovery key each opened the same envelope."
      : "Commit matches the recorded unsalted v1 run: hybrid-signed writer → office, sha256(letter) in the memo." }));
}
// Commit reads start before the address reads below, not after them.
if (!p.commit) $("commit").replaceChildren(pending("Could not load the letter commit from proof.json — reload, or see evidence/m2-recoseal/run.txt in the repo."));
else renderCommit($("commit"), p.commit, false);
$("v2-card").hidden = !p.commitV2;
if (p.commitV2) renderCommit($("commitV2"), p.commitV2, true);

const roles = { alice: "writer (alice)", bob: "office (bob)", eve: "outsider (eve)", candidate: "candidate (reader)", recovery: "recovery key" };
const entries = Object.entries(p.addresses ?? {});
if (!entries.length) $("addrs").append(h("tr", {}, h("td", { colSpan: 4 }, pending("Could not load the addresses from proof.json — reload to try again."))));
for (const [name, addr] of entries) {
  const yes = (ok, extra = "") => h("span", { className: ok ? "res-SUCCESS" : "res-OK", textContent: ok ? `yes${extra}` : "none" });
  const row = h("tr", {}, h("td", { textContent: roles[name] ?? name }), h("td", { className: "mono", textContent: addr }), h("td", { textContent: "…" }), h("td", { textContent: "…" }));
  $("addrs").append(row);
  const [pq, kem] = await Promise.all([getJson(`/qorechain/pqc/v1/account/${addr}`), getJson(`/qorechain/pqc/v1/kem/${addr}`)]);
  row.cells[2].replaceChildren(pq ? yes(!!pq.account?.public_key) : "?");
  row.cells[3].replaceChildren(kem ? yes(kem.found === true, kem.key?.registered_height ? ` · block ${kem.key.registered_height}` : "") : "?");
}
