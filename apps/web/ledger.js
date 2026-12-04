// /ledger: every Sealette letter commit to an office or from a writer, read live with listCommits.
// All data goes into the DOM through textContent / createElement. The page never sees letters.
import { listCommits, restGet } from "./rest.js";
import { $, earliestFirst, isQor1, say } from "./letter.js";
const key = (c) => `${c.to}|${c.hash}`; // one letter = one hash to one office

const DEMO_OFFICE = "qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d"; // bob, the office in the recorded runs (proof.json)
const PAGE = 50, STEP = 4; // each Look up / Load older reads STEP more pages of PAGE transactions
const QOR1 = /qor1[02-9ac-hj-np-z]{38,58}/i; // finds an address in a line; isQor1 then checks its checksum
const TYPO = "not a valid qor1 address (checksum fails — check for a typo)";
const h = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const utc = (t) => (t ? `${t.slice(0, 10)} ${t.slice(11, 19)} UTC` : "?");
const ms = (t) => Date.parse(`${t.slice(0, 19)}Z`); // block times carry nanoseconds
const rtf = new Intl.RelativeTimeFormat("en", { numeric: "always" });
const ago = (t, now) => {
  const s = (now - ms(t)) / 1000;
  return s < 3600 ? rtf.format(-Math.max(1, Math.floor(s / 60)), "minute") : s < 86400 ? rtf.format(-Math.floor(s / 3600), "hour") : rtf.format(-Math.floor(s / 86400), "day");
};
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
// Full value in the DOM (selecting or copying gets all of it); CSS clips the middle; full value in the title.
const short = (v) => h("span", { className: "short", title: v }, h("span", { textContent: v.slice(0, -6) }), h("span", { textContent: v.slice(-6) }));
const txLink = (tx) => h("a", { href: `https://explore.qore.network/tx/${tx}?network=testnet`, className: "mono", title: tx, textContent: `${tx.slice(0, 10)}…` });
// A partial read (older transactions unread, or blocks the public nodes no longer serve) never reads as complete.
const scope = (d) => (d.more ? `in the latest ${d.read} transactions` : d.pruned ? `in blocks from ${d.pruned} up` : "");
const among = (d) => (d.more ? `among the latest ${d.read} transactions read` : scope(d));
const earlier = (d) => `Earliest ${among(d)}; ${d.more ? "older transfers were not read" : `blocks below ${d.pruned} are not served`}, so an earlier commit could exist.`;
// Hiding a focused button drops keyboard focus to <body>: hand it to the result line instead.
const hide = (id, yes = true) => {
  if (yes && $(id).contains(document.activeElement)) ($("status").textContent ? $("status") : $("verdict")).focus();
  $(id).hidden = yes;
};
// "Scroll sideways" shows at any screen width while the table is wider than its box (overlay scrollbars give no cue).
const sideways = () => { const w = $("tableWrap"); $("scrollHint").hidden = w.scrollWidth <= w.clientWidth; };
new ResizeObserver(sideways).observe($("tableWrap"));

const S = { office: "", writer: "", pages: STEP, demo: false, run: 0, data: null };

function readForm() {
  const office = $("fOffice").value.trim().toLowerCase(), writer = $("fWriter").value.trim().toLowerCase();
  const bad = [["fOffice", office, "Office"], ["fWriter", writer, "Writer"]].filter(([, v]) => v && !isQor1(v));
  for (const id of ["fOffice", "fWriter"]) $(id).setAttribute("aria-invalid", String(bad.some((b) => b[0] === id)));
  const err = bad.length ? bad.map(([, v, name]) => `${name}: ${new RegExp(`^${QOR1.source}$`, "i").test(v) ? `${TYPO}.`
    : "not a qor1 address. It starts with qor1 and has 38 more letters and digits."}`).join(" ")
    : !office && !writer ? "Enter an office, a writer, or both." : "";
  $("fErr").textContent = err;
  return err ? null : { office, writer };
}

function syncUrl() {
  const p = String(new URLSearchParams([...(S.office ? [["office", S.office]] : []), ...(S.writer ? [["writer", S.writer]] : [])]));
  if (!S.demo) history.replaceState(null, "", `${location.pathname}${p ? `?${p}` : ""}`);
  $("shareUrl").value = location.href;
}

async function load(older = false) {
  const run = ++S.run, { office, writer, pages } = S;
  const mode = office && writer ? "status" : office ? "office" : "writer";
  $("res-h").textContent = { office: "Office inbox", writer: "Writer history", status: "Letter status" }[mode];
  $("demoNote").hidden = !S.demo;
  $("results").setAttribute("aria-busy", "true"); // Look up stays enabled so it keeps focus; S.run drops out-of-date answers
  $("verdictNext").hidden = true; // Retry and Load older stay in place (and focused) until the answer is in
  $("liveTag").hidden = false;
  if (!older) { S.data = null; $("tableWrap").hidden = true; hide("olderBtn"); $("verdict").textContent = ""; $("verdict").className = "verdict"; $("basis").textContent = ""; }
  $("status").textContent = older ? "Reading older transactions from QoreChain testnet…" : "Reading QoreChain testnet…";
  try {
    const q = { maxPages: pages, limit: PAGE };
    const [res, latest] = await Promise.all([
      listCommits({ ...q, office: office || undefined, writer: office ? undefined : writer }),
      restGet("/cosmos/base/tendermint/v1beta1/blocks/latest").catch(() => null)]);
    // Copies are judged against the office inbox: status mode reads it whole; writer mode also reads the inbox of each
    // office the writer sent to, so re-sending someone else's hash still shows as a copy.
    // shortcut: one inbox read per office the writer sent to; fine for a handful, batch it if writers send to dozens.
    const inboxes = office ? [] : await Promise.all([...new Set(res.commits.map((c) => c.to))].map((o) => listCommits({ ...q, office: o })));
    if (run !== S.run) return;
    const reads = [...inboxes, res];
    const lists = reads.map((r) => [...r.commits].reverse()); // API order is newest first; reversed keeps same-block order
    const asc = earliestFirst([...new Map(lists.flat().map((c) => [c.tx, c])).values()]);
    const first = new Map();
    // Copies are judged per office: the same hash sent to two offices is two letters, not a copy (as in the CLI).
    for (const c of asc) if (!first.has(key(c))) first.set(key(c), c);
    const head = latest?.block?.header;
    S.data = { mode, office, writer, more: reads.some((r) => r.more), pruned: Math.max(0, ...reads.map((r) => r.prunedBelow ?? 0)) || null,
      read: pages * PAGE, asc, first, originals: asc.filter((c) => first.get(key(c)) === c), now: head?.time ? ms(head.time) : Date.now(), head };
    render();
    hide("errRow");
  } catch (e) {
    if (run !== S.run) return;
    S.data = null;
    hide("olderBtn");
    $("tableWrap").hidden = $("liveTag").hidden = true;
    $("verdict").textContent = "";
    $("status").textContent = /^wrong network/.test(e?.message ?? "")
      ? `The API answered for the wrong chain (${e.message.replace(/^wrong network: /, "")}), so nothing is shown.`
      : "Could not reach the QoreChain testnet API (both public nodes). Your search is kept: try again in a moment.";
    $("errRow").hidden = false;
  } finally {
    if (run === S.run) { $("results").setAttribute("aria-busy", "false"); owed(); }
  }
}

function render() {
  const d = S.data;
  const shown = d.writer ? d.asc.filter((c) => c.from === d.writer) : d.asc;
  const mine = shown.filter((c) => d.first.get(key(c)) === c), copies = shown.length - mine.length;
  const num = new Map(shown.map((c, i) => [c, i + 1])); // oldest = 1
  const last = mine.at(-1), partial = scope(d) ? ` ${earlier(d)}` : "";
  let sum = "";

  if (!shown.length) {
    sum = d.mode === "writer" ? `No Sealette commits from this writer ${scope(d) || "yet"}.`
      : d.mode === "office" ? `No Sealette commits to this office ${scope(d) || "yet"}.` : "";
  } else {
    const who = new Set(mine.map((c) => (d.mode === "writer" ? c.to : c.from))).size;
    sum = (last
      ? `${plural(mine.length, "letter commit")} ${d.mode === "writer" ? "to" : "from"} ${plural(who, d.mode === "writer" ? "office" : "writer")}, latest at ${utc(last.time)}.`
        + (copies ? ` ${copies} more ${copies === 1 ? "is a copy" : "are copies"} of an earlier hash.` : "")
      : `No original letter commits: ${copies === 1 ? "1 transaction is a copy" : `${copies} transactions are copies`} of an earlier hash.`)
      + (d.more ? ` Read the latest ${d.read} transactions; older ones are not searched yet.` : "");
  }
  $("status").textContent = `${sum}${d.pruned ? ` The public nodes no longer serve blocks below ${d.pruned}, so older commits are not shown.` : ""}`.trim();

  if (d.mode === "status") {
    const v = $("verdict"), copy = shown.find((c) => d.first.get(key(c)) !== c);
    if (last) {
      v.className = "verdict ok";
      v.textContent = `Yes — ${d.writer} committed a letter to ${d.office} at ${utc(last.time)}, block ${last.height}.${mine.length > 1 ? ` ${mine.length} letter commits in all.` : ""}`
        + partial + (d.more ? " Press Load older to check further back." : "");
      $("verdictNext").hidden = false;
    } else if (copy) {
      const o = d.first.get(key(copy));
      v.className = "verdict bad";
      v.textContent = `No — ${d.writer} only re-sent a hash first committed by ${o.from} in block ${o.height}. The earliest commit counts.${partial}`;
    } else {
      v.className = "verdict bad";
      v.textContent = `No commit from ${d.writer} to ${d.office} found ${scope(d) || "in any transaction to this office"}.`;
    }
  }

  $("rows").replaceChildren(...[...shown].reverse().map((c) => {
    const o = d.first.get(key(c)), copy = o !== c;
    return h("tr", { className: copy ? "copy" : "" },
      h("td", { className: "num", textContent: String(num.get(c)) }),
      h("td", {}, h("time", { dateTime: c.time, textContent: utc(c.time) }), h("br"), h("span", { className: "ago muted", textContent: ago(c.time, d.now) })),
      h("td", { className: "mono block", textContent: c.height }),
      h("td", {}, short(c.from)),
      h("td", {}, short(c.to)),
      h("td", {}, short(c.hash), copy ? h("p", { className: "copy-note", textContent: num.has(o)
        ? `Copy of #${num.get(o)} — the earliest commit counts.` : `Copy of block ${o.height} by ${o.from} — the earliest commit counts.` }) : null),
      h("td", {}, h("span", { className: "res-SUCCESS", textContent: "secp256k1 + ML-DSA-87" })),
      h("td", {}, txLink(c.tx)));
  }));
  $("tableWrap").hidden = !shown.length;
  sideways();
  $("basis").textContent = !shown.length ? "" : d.head?.time ? `Ages are counted from the latest block, ${d.head.height} at ${utc(d.head.time)}.` : "Ages are counted from your clock: the latest block could not be read.";
  hide("olderBtn", !d.more);
}

// Letters owed: checked against the office inbox already read. Never in the URL, never sent anywhere.
function owed() {
  const lines = $("owed").value.split("\n");
  $("owedList").replaceChildren();
  $("owedSum").textContent = "";
  if (!lines.some((l) => l.trim())) return;
  const d = S.data;
  if (!d?.office) {
    $("owedSum").textContent = !S.office ? "Look up an office first: this list is checked against its inbox."
      : $("results").getAttribute("aria-busy") === "true" ? "Reading this office's inbox…" : "Could not read this office's inbox — press Retry above.";
    return;
  }
  let n = 0, got = 0;
  const s = scope(d);
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    const addr = QOR1.exec(line)?.[0].toLowerCase();
    if (!addr) return say("owedList", "bad", `Line ${i + 1}: no qor1 address found.`, false);
    if (!isQor1(addr)) return say("owedList", "bad", `Line ${i + 1}: ${addr} is ${TYPO}.`, false);
    n++;
    const name = line.replace(QOR1, "").replace(/^[\s—–:|,-]+|[\s—–:|,-]+$/g, "");
    const who = name ? `${name} (${addr})` : addr;
    const mine = d.originals.filter((c) => c.from === addr), last = mine.at(-1); // copies don't count
    if (last) {
      got++;
      say("owedList", "ok", `Received — ${who}: ${utc(last.time)}, block ${last.height}${mine.length > 1 ? `, ${mine.length} commits in all` : ""}`
        + `${s ? ` (earliest ${among(d)})` : ""}.`, false);
    }
    else say("owedList", "info", `Not yet — ${who}${s ? ` (not ${s})` : ""}.`, false);
  });
  $("owedSum").textContent = `${got} of ${n} received${s ? ` ${s}` : ""}.`;
}

$("lookup").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = readForm();
  if (!f) return;
  Object.assign(S, f, { pages: STEP, demo: false });
  syncUrl();
  load();
});
$("retryBtn").addEventListener("click", () => load());
// shortcut: Load older re-reads from page 1 with more pages (listCommits has no start page); fine for a few hundred txs.
$("olderBtn").addEventListener("click", () => {
  if ($("results").getAttribute("aria-busy") === "true") return; // the button stays in place while reading: ignore repeat clicks
  S.pages += STEP;
  load(true);
});
$("owed").addEventListener("input", owed);
$("copyBtn").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("shareUrl").value); $("copyMsg").textContent = "Link copied."; }
  catch { $("shareUrl").focus(); $("shareUrl").select(); $("copyMsg").textContent = "Link selected: press Ctrl+C (⌘C on a Mac) to copy it."; }
});

const q = new URLSearchParams(location.search);
S.demo = !q.get("office") && !q.get("writer");
$("fOffice").value = S.demo ? DEMO_OFFICE : q.get("office") ?? "";
$("fWriter").value = q.get("writer") ?? "";
const f = readForm();
if (f) { Object.assign(S, f); syncUrl(); load(); }
else { $("shareUrl").value = location.href; $("status").textContent = "Fix the address above, then press Look up."; }
