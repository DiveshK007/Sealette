const REST = "https://api-testnet.qore.host";
const $ = (id) => document.getElementById(id);
// Tiny DOM helper: all data goes in via textContent.
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const txLink = (hash) => h("a", { href: `https://explore.qore.network/tx/${hash}?network=testnet`, className: "mono", textContent: `${hash.slice(0, 12)}…` });
const getJson = async (p) => { try { const r = await fetch(REST + p); return r.ok ? r.json() : null; } catch { return null; } };
const pending = (msg) => h("p", {}, h("span", { className: "tag pending", textContent: "Not live yet" }), ` ${msg}`);

function stepsTable(steps) {
  if (!steps.length) return pending("This run has not been recorded yet.");
  return h("table", {},
    h("thead", {}, h("tr", {}, h("th", { textContent: "Step" }), h("th", { textContent: "Tx" }), h("th", { textContent: "Result" }))),
    h("tbody", {}, ...steps.map((s) => h("tr", {},
      h("td", {}, h("code", { textContent: s.cmd }), h("details", {}, h("summary", { textContent: "output" }), h("pre", { textContent: s.out }))),
      h("td", {}, ...(s.txs.length ? s.txs.flatMap((t) => [txLink(t), h("br")]) : ["—"])),
      h("td", { className: `res-${s.result}`, textContent: s.result })))));
}

const p = await fetch("/proof.json").then((r) => r.json()).catch(() => ({ addresses: {}, m1: [], m2: [] }));
$("generated").textContent = p.generated ? `proof.json generated ${p.generated}` : "";
$("m1").append(stepsTable(p.m1 ?? []));
$("m2").append(stepsTable(p.m2 ?? []));

const roles = { alice: "writer (alice)", bob: "office (bob)", eve: "outsider (eve)" };
const entries = Object.entries(p.addresses ?? {});
if (!entries.length) $("addrs").append(h("tr", {}, h("td", { colSpan: 4 }, pending("Addresses appear after the first recorded run."))));
for (const [name, addr] of entries) {
  const yes = (ok, extra = "") => h("span", { className: ok ? "res-OK" : "res-REFUSED", textContent: ok ? `yes${extra}` : "no" });
  const row = h("tr", {}, h("td", { textContent: roles[name] ?? name }), h("td", { className: "mono", textContent: addr }), h("td", { textContent: "…" }), h("td", { textContent: "…" }));
  $("addrs").append(row);
  const [pq, kem] = await Promise.all([getJson(`/qorechain/pqc/v1/account/${addr}`), getJson(`/qorechain/pqc/v1/kem/${addr}`)]);
  row.cells[2].replaceChildren(yes(!!pq?.account?.public_key));
  row.cells[3].replaceChildren(yes(kem?.found === true, kem?.key?.registered_height ? ` · block ${kem.key.registered_height}` : ""));
}

if (!p.commit) $("commit").append(pending("No letter commit recorded yet."));
else {
  const tx = await getJson(`/cosmos/tx/v1beta1/txs/${p.commit.tx}`);
  const memo = tx?.tx?.body?.memo ?? "(could not read)";
  const m = tx?.tx?.body?.messages?.[0] ?? {};
  const ok = memo === `recoseal-letter-v1:${p.commit.sha256}` && m.from_address === p.commit.writer && m.to_address === p.commit.office;
  $("commit").append(
    h("p", {}, "Tx ", txLink(p.commit.tx), ` · block ${tx?.tx_response?.height ?? "?"}`),
    h("p", {}, "Memo on chain: ", h("code", { textContent: memo })),
    h("p", {}, "From ", h("code", { textContent: m.from_address ?? "?" }), " to ", h("code", { textContent: m.to_address ?? "?" })),
    h("p", { className: `verdict ${ok ? "ok" : "bad"}`, textContent: ok ? "Commit matches the recorded unsalted v1 run: writer → office, sha256(letter) in the memo. A salted v2 commit is not this transaction." : "Commit does not match the recorded run." }));
}
