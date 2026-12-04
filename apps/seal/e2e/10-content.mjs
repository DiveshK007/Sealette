// Content pass: the home hero shows the salted v2 commit, /proof reads the network policy live, /judges links the
// ledger and the policy. Each page: no CSP violations and nothing past the edge at 360 px.
const BOB = "qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d";
const explorer = (tx) => `https://explore.qore.network/tx/${tx}?network=testnet`;
const hasLink = (sel, href) => `[...document.querySelectorAll(${JSON.stringify(sel)})].some((a) => a.href === ${JSON.stringify(href)})`;
const policyValues = `Object.fromEntries([...document.querySelectorAll("#policy [data-k]")].map((d) => [d.dataset.k, d.textContent]))`;
// Text that runs past the 360 px edge (outside the sideways-scrolling tables), and the page's own scroll width.
const overflow360 = `(() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { if (n.parentElement.closest(".scroll")) continue;
    const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect();
    if (b.width && b.right > 360.5) out.push(n.textContent.trim().slice(0, 24)); }
  if (document.documentElement.scrollWidth > 360) out.push("scrollWidth " + document.documentElement.scrollWidth);
  return out; })()`;

export default async (t) => {
  const v1 = t.proof.commit, v2 = t.proof.commitV2;
  const ledger = `${t.BASE}/ledger?office=${BOB}`;

  // Home: the hero record is the salted v2 commit, with the judged v1 run as a small line.
  await t.go("/");
  const hero = await t.js(`document.querySelector(".record").textContent`);
  t.check(hero.includes(v2.sha256) && !hero.includes(v1.sha256), "content /: hero record shows the salted v2 memo hash, not the v1 one");
  t.check(await t.js(hasLink(".record a", explorer(v2.tx))), "content /: hero links the v2 tx on the testnet explorer (?network=testnet)");
  t.check(await t.js(hasLink(".record a", explorer(v1.tx))), "content /: hero keeps a line for the judged v1 tx");
  t.check(await t.js(`[...document.querySelectorAll(".record .readers li")].map((li) => li.textContent).join("|")`) === "Office MATCH|Candidate MATCH|Recovery key MATCH",
    "content /: hero lists office, candidate and recovery key, each MATCH");
  t.check(await t.js(`[...document.querySelectorAll('a[href*="explore.qore.network"]')].every((a) => a.search === "?network=testnet")`), "content /: every explorer link opens testnet");
  t.check(await t.js(`(() => { const dd = [...document.querySelectorAll(".record dt")].find((d) => d.textContent === "Purpose")?.nextElementSibling;
    return dd?.querySelector(".mono")?.textContent === "recoseal-letter-v1" && !!dd.querySelector(".kv-note")?.textContent.includes("salted v2"); })()`),
    "content /: hero Purpose keeps recoseal-letter-v1 and notes that this commit is salted v2");
  const band = await t.js(`document.querySelector(".ledger").textContent`);
  t.check(band.includes("salted v2") && band.includes("3 readers") && band.includes("11,218,377"), "content /: proof band has the salted v2 row");
  t.check(await t.js(hasLink(".ledger a", ledger)), "content /: proof band links the letter ledger");
  const ids = ["letter", "seal", "openOffice", "openCandidate", "openRecovery", "openEve", "tamper", "swap", "withCandidate", "withRecovery", "hashline", "hash", "trylog",
    "vtx", "vsalt", "vletter", "verifyBtn", "loadSample", "loadSwapped", "loadV2", "vlog", "verdict"];
  const missing = await t.js(`${JSON.stringify(ids)}.filter((id) => !document.getElementById(id))`);
  t.check(missing.length === 0, `content /: every id app.js uses is still there${missing.length ? ` (missing ${missing})` : ""}`);
  await t.pageClean("content /");

  // /proof: the policy shows whatever the API returns (stub values differ from live ones to prove nothing is hardcoded).
  const fake = (u) => (u.pathname === "/qorechain/pqc/v1/params"
    ? [200, { params: { pqc_primary: false, allow_classical_fallback: true, min_security_level: 3, default_signature_algo_name: "test-algo", hybrid_signature_mode_name: "optional" } }]
    : u.pathname === "/cosmos/base/tendermint/v1beta1/blocks/latest" ? [200, { block: { header: { height: "777", time: "2030-01-01T00:00:00Z" } } }] : null);
  t.routes.push(fake);
  await t.go("/proof");
  if (await t.until(`document.querySelector('#policy [data-k="height"]').textContent === "777"`, "policy from a changed API answer")) {
    const v = await t.js(policyValues);
    t.check(v.pqc_primary === "false" && v.allow_classical_fallback === "true" && v.min_security_level === "3" && v.default_signature_algo_name === "test-algo"
      && v.hybrid_signature_mode_name === "optional" && v.time === "2030-01-01T00:00:00Z", "content /proof: policy values are exactly what the API returned");
  }
  t.routes.splice(t.routes.indexOf(fake), 1);

  // Record the order of API reads, and every text the v1 card shows, from the first moment of the page.
  const seen = [], rec = (u) => { seen.push(u.pathname); return null; };
  t.routes.unshift(rec);
  const { identifier } = await t.cdp("Page.addScriptToEvaluateOnNewDocument", { source:
    `window.__commitText=[];new MutationObserver(()=>{const s=document.getElementById("commit")?.textContent;if(s&&__commitText.at(-1)!==s)__commitText.push(s)}).observe(document,{childList:true,subtree:true,characterData:true})` });
  await t.go("/proof");
  await t.cdp("Page.removeScriptToEvaluateOnNewDocument", { identifier });
  if (await t.until(`document.querySelectorAll(".commit-body .verdict").length === 2 && ![...document.querySelectorAll("#addrs td")].some((td) => td.textContent === "…")`, "proof commits and addresses read")) {
    t.check(await t.js(`document.querySelectorAll("#commit .verdict.ok, #commitV2 .verdict.ok").length === 2`), "content /proof (API up): both commit cards are green");
    const firstTx = seen.findIndex((x) => x.startsWith("/cosmos/tx/v1beta1/txs/")), lastAddr = seen.findLastIndex((x) => /^\/qorechain\/pqc\/v1\/(account|kem)\//.test(x));
    t.check(firstTx >= 0 && firstTx < lastAddr, `content /proof: commit reads start before the address reads finish (tx read #${firstTx}, last address read #${lastAddr})`);
    t.check((await t.js("window.__commitText"))?.[0] === "Reading the commit from testnet…", "content /proof: the v1 card says it is reading the commit before the verdict");
  }
  t.routes.splice(t.routes.indexOf(rec), 1);
  if (await t.until(`document.querySelector('#policy [data-k="height"]').textContent === "11218800"`, "policy read")) {
    const v = await t.js(policyValues);
    t.check(v.hybrid_signature_mode_name === "required" && v.allow_classical_fallback === "false" && v.pqc_primary === "true" && v.min_security_level === "5"
      && v.default_signature_algo_name === "dilithium5" && v.time === "2026-12-04T00:00:00Z", "content /proof: policy shows the stubbed live params and latest block");
  }
  const names = await t.js(`[...document.querySelectorAll("#policy dt")].map((d) => d.textContent).join(" ")`);
  t.check(["hybrid_signature_mode_name", "allow_classical_fallback", "pqc_primary", "min_security_level", "default_signature_algo_name"].every((n) => names.includes(n)),
    "content /proof: policy shows each field name as the API spells it");
  t.check(await t.js(`document.getElementById("policyMsg").textContent === "" && document.getElementById("apiwarn").hidden`), "content /proof: no could-not-read line when the API answers");
  t.check(await t.js(hasLink("a", ledger)), "content /proof: links the letters received by the office");
  await t.until(`document.querySelector("#commitV2 .verdict")`, "v2 card");
  t.check(await t.js(`(document.getElementById("commitV2").textContent.match(/Salt of the public sample letter/g) || []).length === 1 && !document.getElementById("commit").textContent.includes("Salt of the public sample letter")`),
    "content /proof: exactly one salt line, on the v2 card only");
  t.check(await t.js(`document.getElementById("v2-card").compareDocumentPosition(document.getElementById("addrs")) & Node.DOCUMENT_POSITION_FOLLOWING`) > 0,
    "content /proof: the v2 commit card sits with the v1 card, above the addresses");
  await t.pageClean("content /proof");

  t.setApiUp(false);
  await t.go("/proof");
  if (await t.until(`document.getElementById("policyMsg").textContent.includes("Could not read")`, "policy could-not-read line")) {
    t.check(await t.js(`!document.getElementById("apiwarn").hidden`), "content /proof (API down): the API banner shows");
    t.check(Object.values(await t.js(policyValues)).every((x) => x === "?"), "content /proof (API down): every policy value reads ?");
  }
  if (await t.until(`["commit", "commitV2"].every((id) => document.getElementById(id).textContent.includes("Could not read this tx from the testnet API just now"))`, "commit pending notes (API down)"))
    t.check(await t.js(`!document.querySelector(".commit-body .verdict.bad") && ![...document.querySelectorAll(".commit-body")].some((e) => e.textContent.includes("does not match"))`),
      "content /proof (API down): neither commit card turns red; each shows the could-not-read note");
  if (await t.until(`![...document.querySelectorAll("#addrs td")].some((td) => td.textContent === "…")`, "address reads (API down)"))
    t.check(await t.js(`[...document.querySelectorAll("#addrs tr")].every((r) => r.cells[2].textContent === "?" && r.cells[3].textContent === "?")`),
      "content /proof (API down): unread key cells show ?, not none");
  t.setApiUp(true);

  // /judges: both commits, the ledger and the live policy, six steps at most.
  await t.go("/judges");
  t.check(await t.js(hasLink("#proof-table a", explorer(v1.tx))) && await t.js(hasLink("#proof-table a", explorer(v2.tx))), "content /judges: the proof table links both commits on testnet");
  // One proof table: /judges and /proof render the same rows, keyless rows first, each with a verdict pill.
  const ptRows = `JSON.stringify([...document.querySelectorAll("#proof-table tbody tr:not(.pt-group)")].map((r) => [...r.cells].map((c) => c.textContent.trim())))`;
  const judgesRows = JSON.parse(await t.js(ptRows));
  t.check(judgesRows.length === 17 && judgesRows[0][1] === "cd apps/seal && npm ci && npm test" && judgesRows[1][3].startsWith("MATCH") && judgesRows[2][3].startsWith("REFUSED"),
    `content /judges: proof table has 17 rows, keyless path first (${judgesRows.length})`);
  t.check(await t.js(`[...document.querySelectorAll("#proof-table tbody tr:not(.pt-group)")].every((r) => /^res-(MATCH|REFUSED|SUCCESS)$/.test(r.cells[3].querySelector("span")?.className ?? ""))`),
    "content /judges: every proof-table row ends in MATCH, REFUSED or SUCCESS");
  await t.go("/proof");
  t.check(JSON.stringify(JSON.parse(await t.js(ptRows))) === JSON.stringify(judgesRows), "content /proof: shows the same proof table as /judges");
  await t.go("/judges");
  t.check(await t.js(hasLink("a", ledger)), "content /judges: links the office's letter ledger");
  t.check(await t.js(hasLink("a", `${t.BASE}/proof#policy`)), "content /judges: points to the live network policy");
  t.check(await t.js(`document.querySelectorAll(".jsteps > li").length`) <= 6, "content /judges: still six steps at most");
  await t.pageClean("content /judges");

  // 360 px wide: nothing past the edge on /, /proof and /judges.
  await t.cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 740, deviceScaleFactor: 2, mobile: true });
  try {
    for (const p of ["/", "/proof", "/judges"]) {
      await t.go(p);
      if (p === "/proof") await t.until(`document.querySelector('#policy [data-k="time"]').textContent !== "…"`, "policy at 360 px");
      const over = await t.js(overflow360);
      t.check(over.length === 0, `content ${p}: nothing runs past 360 px${over.length ? ` (${over.join(" | ")})` : ""}`);
    }
  } finally {
    await t.cdp("Emulation.clearDeviceMetricsOverride");
  }
};
