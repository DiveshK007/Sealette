// Browser test of apps/web under the production CSP, in headless Chrome over the DevTools protocol (no extra deps).
// The testnet API is stubbed: the recorded commit comes from proof.json, and a throwaway test account (made here,
// never on chain) stands in for a real office on /use. Run: node e2e-web.mjs   (Node 22+, Chrome installed)
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { generateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { addressFromPublicKey, deriveCanonicalPqKey, deriveClassicalKey } from "@qorechain/qoresign";
import { deriveSealKeys, sealSeedFromMnemonic, signRecipientCard } from "@qorechain/qoreseal";
import { openKeyJson, PURPOSE } from "./letter.mjs";

const WEB = new URL("../web/", import.meta.url).pathname;
const CHAIN = "qorechain-diana";
const proof = JSON.parse(fs.readFileSync(path.join(WEB, "proof.json"), "utf8"));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sealette-e2e-"));
const b64 = (u) => Buffer.from(u).toString("base64");
let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) failures++; };

// ---- throwaway accounts (test data only, never on chain) ----
function account() {
  const mnemonic = generateMnemonic(wordlist, 256);
  const classical = deriveClassicalKey({ mnemonic });
  const address = addressFromPublicKey(classical.publicKey, "secp256k1").bech32;
  const pq = deriveCanonicalPqKey({ mnemonic, address });
  const sealKeys = deriveSealKeys({ mnemonic, index: 0 });
  const card = signRecipientCard({ chainId: CHAIN, address, keys: sealKeys, classicalKey: classical, pqKey: pq });
  return { mnemonic, address, pq, sealKeys, card };
}
const acct = account(), reader = account();
const office = acct.address, card = acct.card;
const accounts = new Map([[office, acct], [reader.address, reader]]);
const keyFile = (a, name) => { const p = path.join(tmp, name); fs.writeFileSync(p, JSON.stringify(openKeyJson({ chainId: CHAIN, address: a.address, seeds: [sealSeedFromMnemonic({ mnemonic: a.mnemonic, index: 0 })] }))); return p; };
const openKeyPath = keyFile(acct, "office-open-key.json"), readerKeyPath = keyFile(reader, "reader-open-key.json");
// The reader's card is not on the site: the user brings it as a file. A forged copy has someone else's X25519 key.
const readerCardPath = path.join(tmp, "reader-card.json"), forgedCardPath = path.join(tmp, "forged-card.json");
fs.writeFileSync(readerCardPath, JSON.stringify(reader.card));
fs.writeFileSync(forgedCardPath, JSON.stringify({ ...reader.card, x25519PublicKey: acct.card.x25519PublicKey }));

// ---- stubbed testnet REST ----
const txs = {};
// Shaped like the REST answer for a QoreSign hybrid tx: the ML-DSA-87 layer sits in body.extension_options.
// memo: pass a full memo to store something other than a Sealette commit (e.g. a funding transfer).
const addTx = (hash, { sha256, writer, office: to, memo }, height = "1", hybrid = true, time = "2026-12-03T12:00:00Z") => {
  txs[hash] = { tx: { body: { memo: memo ?? `${PURPOSE}:${sha256}`, messages: [{ "@type": "/cosmos.bank.v1beta1.MsgSend", from_address: writer, to_address: to }],
    extension_options: hybrid ? [{ "@type": "/qorechain.pqc.v1.PQCHybridSignature" }] : [] } }, tx_response: { code: 0, height, timestamp: time, txhash: hash } };
};
if (proof.commit) addTx(proof.commit.tx, proof.commit, "11155919", true, "2026-12-02T16:18:37Z");
if (proof.commitV2) addTx(proof.commitV2.tx, proof.commitV2, "11218377", true, "2026-12-03T17:38:05Z");
// Copied from the live /qorechain/pqc/v1/params answer on 4 Dec 2026.
const PQC_PARAMS = { params: { pqc_primary: true, allow_classical_fallback: false, min_security_level: 5, default_migration_blocks: "1000000", default_signature_algo: 1, default_signature_algo_name: "dilithium5", hybrid_signature_mode: 2, hybrid_signature_mode_name: "required" } };
const network = { name: "qorechain-diana" }; // what node_info answers; a test may switch it to another chain
const routes = []; // extra stub routes from e2e/*.mjs plugins: (url: URL) => [status, body] | null
// GET /cosmos/tx/v1beta1/txs?query=transfer.recipient='…' | message.sender='…' [AND tx.height>=N] with page=, limit=,
// shaped like the live node (checked 4 Dec 2026): pagination.* ignored; no order_by = oldest first; within a block,
// later txs first when newest first; a page past the end answers 500; pruned history (pruned.below) answers 500
// "lowest height is N" unless the query has a tx.height>= filter at or above it.
const pruned = { below: null };
function search(u) {
  const q = u.searchParams.get("query") ?? "";
  const m = /^(transfer\.recipient|message\.sender)='(qor1[0-9a-z]+)'(?: AND tx\.height>=(\d+))?$/.exec(q);
  if (!m) return [400, { code: 3, message: "bad query" }];
  const from = m[3] ? Number(m[3]) : 0;
  const all = Object.values(txs).map((t, i) => ({ t, i })).filter(({ t }) => {
    const msg = t.tx.body.messages[0];
    return m[1] === "message.sender" ? msg.from_address === m[2] : msg.to_address === m[2];
  });
  if (pruned.below && from < pruned.below && all.some(({ t }) => Number(t.tx_response.height) < pruned.below)) {
    return [500, { code: 13, message: `height ${pruned.below - 1} is not available, lowest height is ${pruned.below}`, details: [] }];
  }
  const asc = all.filter(({ t }) => Number(t.tx_response.height) >= from)
    .sort((a, b) => Number(a.t.tx_response.height) - Number(b.t.tx_response.height) || a.i - b.i).map(({ t }) => t);
  const hit = u.searchParams.get("order_by") === "ORDER_BY_DESC" ? asc.reverse() : asc;
  const limit = Number(u.searchParams.get("limit") ?? 100), page = Number(u.searchParams.get("page") ?? 1);
  const pages = Math.max(1, Math.ceil(hit.length / limit));
  if (page > pages) return [500, { code: 13, message: `failed to search for txs: page should be within [1, ${pages}] range, given ${page}`, details: [] }];
  const slice = hit.slice((page - 1) * limit, page * limit);
  return [200, { txs: slice.map((t) => t.tx), tx_responses: slice.map((t) => ({ ...t.tx_response, tx: t.tx })), total: String(hit.length) }];
}
function api(url) {
  const u = new URL(url), p = u.pathname;
  for (const r of routes) { const hit = r(u); if (hit) return hit; }
  if (p === "/cosmos/tx/v1beta1/txs") return search(u);
  if (p === "/qorechain/pqc/v1/params") return [200, PQC_PARAMS];
  if (p === "/cosmos/base/tendermint/v1beta1/node_info") return [200, { default_node_info: { network: network.name } }];
  if (p === "/cosmos/base/tendermint/v1beta1/blocks/latest") return [200, { block: { header: { height: "11218800", time: "2026-12-04T00:00:00Z" } } }];
  let m;
  let a;
  if ((m = /^\/qorechain\/pqc\/v1\/kem\/(.+)$/.exec(p)) && (a = accounts.get(m[1])))
    return [200, { found: true, key: { address: a.address, algorithm_id: 2, algorithm_name: "mlkem1024", public_key: b64(a.sealKeys.mlkemPublicKey), registered_height: "42" } }];
  if ((m = /^\/qorechain\/pqc\/v1\/account\/(.+)$/.exec(p)) && (a = accounts.get(m[1])))
    return [200, { found: true, account: { public_key: b64(a.pq.publicKey), key_type: "dilithium5", possession_proven: true } }];
  if ((m = /^\/cosmos\/tx\/v1beta1\/txs\/([0-9A-F]{64})$/i.exec(p))) return txs[m[1]] ? [200, txs[m[1]]] : [404, { code: 5, message: "tx not found" }];
  return [200, { found: false }]; // what the live API answers for an address with no key (eve on /proof)
}

// ---- static server with vercel.json headers and clean URLs ----
const vercel = JSON.parse(fs.readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"));
const headers = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));
const extra = { [`/cards/${office}.json`]: JSON.stringify(card) };
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".txt": "text/plain" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (extra[p]) { res.writeHead(200, { ...headers, "content-type": "application/json" }); return res.end(extra[p]); }
  if (p === "/") p = "/index.html";
  else if (!path.extname(p)) p += ".html";
  const f = path.join(WEB, path.normalize(p));
  if (!f.startsWith(WEB) || !fs.existsSync(f)) { res.writeHead(404, { ...headers, "content-type": "text/html" }); return fs.createReadStream(path.join(WEB, "404.html")).pipe(res); }
  res.writeHead(200, { ...headers, "content-type": TYPES[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const BASE = `http://127.0.0.1:${server.address().port}`;

// ---- Chrome over CDP ----
const chromePath = process.env.CHROME_PATH ?? [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium",
].find((p) => fs.existsSync(p));
if (!chromePath) throw new Error("Chrome not found: set CHROME_PATH");
const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${path.join(tmp, "profile")}`,
  "--no-first-run", "--no-default-browser-check", "--disable-gpu", ...(process.platform === "linux" ? ["--no-sandbox"] : []), "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((ok, no) => {
  let buf = "";
  chrome.stderr.on("data", (d) => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) ok(m[1]); });
  chrome.on("exit", () => no(new Error(`Chrome exited: ${buf.slice(0, 400)}`)));
});
const ws = new WebSocket(wsUrl);
await new Promise((ok) => ws.addEventListener("open", ok));
let seq = 0;
const pending = new Map(), listeners = [];
ws.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { const { ok, no } = pending.get(msg.id); pending.delete(msg.id); msg.error ? no(new Error(msg.error.message)) : ok(msg.result); }
  else for (const l of listeners) l(msg);
});
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const id = ++seq; pending.set(id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });

const { targetId } = await send("Target.createTarget", { url: "about:blank" });
const { sessionId: S } = await send("Target.attachToTarget", { targetId, flatten: true });
const cdp = (method, params) => send(method, params, S);
let apiUp = true, loaded = false;
const errors = [];
listeners.push(async (msg) => {
  if (msg.sessionId !== S) return;
  if (msg.method === "Page.loadEventFired") loaded = true;
  if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  if (msg.method === "Fetch.requestPaused") {
    const { requestId, request } = msg.params;
    // A navigation can cancel a paused request before we answer it: ignore "invalid InterceptionId".
    if (!apiUp) return cdp("Fetch.failRequest", { requestId, errorReason: "ConnectionRefused" }).catch(() => {});
    const [status, body] = api(request.url);
    cdp("Fetch.fulfillRequest", { requestId, responseCode: status, responseHeaders: [{ name: "content-type", value: "application/json" }, { name: "access-control-allow-origin", value: "*" }], body: b64(JSON.stringify(body)) }).catch(() => {});
  }
});
await cdp("Page.enable");
await cdp("Runtime.enable");
await cdp("Fetch.enable", { patterns: [{ urlPattern: "https://api-testnet*" }] });
await cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.__csp=[];document.addEventListener('securitypolicyviolation',e=>window.__csp.push(e.violatedDirective+' '+e.blockedURI))" });
await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: tmp });

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const js = async (expr) => (await cdp("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result.value;
async function until(expr, what, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await js(expr)) return true;
  check(false, `timed out: ${what}`);
  return false;
}
async function go(p) {
  loaded = false;
  await cdp("Page.navigate", { url: BASE + p });
  for (const end = Date.now() + 15000; !loaded && Date.now() < end;) await sleep(50);
  await sleep(300);
}
const click = (id) => js(`document.getElementById(${JSON.stringify(id)}).click()`);
const text = (id) => js(`document.getElementById(${JSON.stringify(id)}).textContent`);
const logHas = (id, s) => `document.getElementById(${JSON.stringify(id)}).textContent.includes(${JSON.stringify(s)})`;
async function setFile(id, file) {
  const { root } = await cdp("DOM.getDocument");
  const { nodeId } = await cdp("DOM.querySelector", { nodeId: root.nodeId, selector: `#${id}` });
  await cdp("DOM.setFileInputFiles", { nodeId, files: [file] });
}
async function pageClean(name) {
  const csp = await js("window.__csp");
  check(csp.length === 0, `${name}: no CSP violations${csp.length ? ` (${csp.join("; ")})` : ""}`);
}

try {
  // Home: Try it with three readers, then Verify against the stubbed chain.
  await go("/");
  await click("seal");
  await until(`!document.getElementById("hashline").hidden`, "seal");
  for (const [id, label] of [["openOffice", "Office: opened"], ["openCandidate", "Candidate: opened"], ["openRecovery", "Recovery key: opened"]]) {
    await click(id);
    await until(logHas("trylog", label), label);
  }
  check((await text("trylog")).match(/commitment MATCH/g)?.length === 3, "home: office, candidate and recovery each open the same envelope: MATCH");
  await click("openEve"); check(await js(logHas("trylog", "Eve: CANNOT OPEN")), "home: Eve CANNOT OPEN");
  await click("tamper"); check(await js(logHas("trylog", "no longer opens")), "home: one flipped bit is REFUSED");
  await click("swap"); if (await until(logHas("trylog", "Swapped letter: opened, but commitment"), "swap")) check(true, "home: swapped letter is REFUSED");
  await click("loadSample"); await until(`document.getElementById("vletter").value.length > 0`, "sample");
  await click("verifyBtn"); await until(logHas("verdict", "MATCH"), "verify v1");
  check((await text("verdict")).startsWith("MATCH — unsalted v1"), "home: Verify recorded letter: MATCH v1");
  await click("loadSwapped"); await until(`document.getElementById("vletter").value.includes("NOT")`, "swapped sample");
  await click("verifyBtn"); if (await until(logHas("verdict", "REFUSED"), "verify swapped")) check(true, "home: Verify swapped letter: REFUSED");
  if (proof.commitV2?.salt) {
    await click("loadV2"); await until(`document.getElementById("vsalt").value.length === 64 && document.getElementById("vletter").value.includes("I recommend") && !document.getElementById("vletter").value.includes("NOT")`, "v2 sample");
    await click("verifyBtn"); if (await until(logHas("verdict", "MATCH — salted v2"), "verify v2")) check(true, "home: Verify salted v2 sample: MATCH v2");
  }
  await pageClean("home");

  // /use: seal to the test office's key "on chain", commit through a stub QoreX wallet, open with its key file.
  // The stub records the request and answers like the QoreX dApp guide's signAndBroadcast.
  const writer = account().address, TX = "CD".repeat(32);
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `window.qorex = { native: { capabilities: ["signAndBroadcast"],
    enable: async () => {}, getKey: async () => ({ bech32Address: ${JSON.stringify(writer)} }),
    signAndBroadcast: async (r) => { window.__qx = { chainId: r.chainId, typeUrl: r.messages[0].typeUrl, memo: r.memo, value: [...r.messages[0].value] };
      return { txHash: ${JSON.stringify(TX)}, code: 0, shield: "shielded" }; } } };` });
  await go("/use");
  await js(`document.getElementById("rOffice").value = ${JSON.stringify(office)}`);
  await click("rSeal");
  if (!(await until(logHas("rlog", "Sealed hybrid"), "seal to real office"))) console.log(`     log: ${await text("rlog")}`);
  check(await js(logHas("rlog", "registered at block 42; recipient card from this site")), "use: read the office key from the API and found its card");
  const hash = /sha256\(salt\|\|letter\) ([0-9a-f]{64})/.exec(await text("rlog"))?.[1];
  check(!!hash, "use: shows the salted commitment");
  await click("rEnv"); await click("rRec");
  let files = [];
  for (const end = Date.now() + 10000; files.length < 2 && Date.now() < end; await sleep(100)) files = fs.readdirSync(tmp).filter((f) => /^\d+\.(qoreseal|json)$/.test(f));
  check(files.length === 2, "use: envelope and record download");
  const recPath = path.join(tmp, files.find((f) => f.endsWith(".json")));
  const record = JSON.parse(fs.readFileSync(recPath, "utf8"));
  check(record.hash === hash && record.office === office && record.commitTx === null, "use: record carries the hash and the office, no commit yet");
  await click("rCommit");
  await until(logHas("rlog", "Committed: tx"), "QoreX commit");
  const req = await js("window.__qx");
  const bytes = Buffer.from(req?.value ?? []).toString("latin1");
  check(req?.chainId === CHAIN && req.typeUrl === "/cosmos.bank.v1beta1.MsgSend" && req.memo === `${PURPOSE}:${hash}` && bytes.includes(writer) && bytes.includes(office) && bytes.includes("uqor"),
    "use: Commit with QoreX asks the wallet for MsgSend writer -> office, 1 uqor, memo = the hash, on diana");
  addTx(TX, { sha256: hash, writer, office });
  fs.rmSync(recPath);
  await click("rRec");
  let rec2 = null;
  for (const end = Date.now() + 10000; !rec2 && Date.now() < end; await sleep(100)) { try { rec2 = JSON.parse(fs.readFileSync(recPath, "utf8")); } catch { /* not written yet */ } }
  check(rec2?.commitTx === TX && rec2.writer === writer, "use: the record downloaded after the commit names the tx and the writer");
  await setFile("oEnv", path.join(tmp, record.envelope));
  await setFile("oRec", recPath);
  await setFile("oKey", openKeyPath);
  await until(logHas("olog", "Read in this tab only"), "key loaded");
  await click("oOpen");
  await until(`document.getElementById("overdict").textContent.length > 0`, "open");
  check((await text("overdict")).startsWith(`MATCH (salted v2) — committed by ${writer} to you, the office`), "use: office key file opens it; MATCH names the writer and says the commit is to this office");
  check(await js(logHas("olog", "Opened as office")), "use: knows the key belongs to the office");
  // The same letter, but the record points at a commit without the ML-DSA-87 layer: refused.
  const TX2 = "EF".repeat(32);
  addTx(TX2, { sha256: hash, writer, office }, "2", false);
  const noHybrid = path.join(tmp, "no-hybrid.json");
  fs.writeFileSync(noHybrid, JSON.stringify({ ...rec2, commitTx: TX2 }));
  await setFile("oRec", noHybrid); await until(logHas("olog", "Record no-hybrid.json"), "record swap"); await click("oOpen");
  await until(logHas("overdict", "REFUSED"), "non-hybrid commit");
  check((await text("overdict")).includes("not a hybrid-signed"), "use: a commit tx without the hybrid layer is REFUSED");
  // A committed record that doesn't name its writer is not accepted.
  const noWriter = path.join(tmp, "no-writer.json");
  fs.writeFileSync(noWriter, JSON.stringify({ ...rec2, writer: null }));
  await setFile("oRec", noWriter);
  if (await until(logHas("olog", "no-writer.json is not a Sealette record"), "writerless record")) check(true, "use: a committed record without a writer is rejected");
  // A reader whose card the user brings as a file: hybrid seal to both. A forged card is refused.
  await js(`document.getElementById("rAlso").value = ${JSON.stringify(reader.address)}`);
  await setFile("rCards", forgedCardPath);
  await until(logHas("rlog", "checked against the chain when you seal"), "forged card loaded");
  await click("rSeal");
  await until(logHas("rlog", "Not sealed"), "forged card refused");
  check(!(await js(logHas("rlog", "Sealed hybrid"))), "use: a card that doesn't match the chain is refused, nothing sealed");
  await setFile("rCards", readerCardPath);
  await click("rSeal");
  await until(logHas("rlog", "Sealed hybrid (ML-KEM-1024 + X25519) to 2 readers"), "brought card");
  check(await js(logHas("rlog", "recipient card from your file")), "use: a card brought as a file gives a hybrid seal to an office not published here");
  // The reader opens the same envelope: MATCH, but told plainly the commit went to the office, not to them.
  const hash3 = /sha256\(salt\|\|letter\) ([0-9a-f]{64})/.exec(await text("rlog"))?.[1];
  for (const f of fs.readdirSync(tmp).filter((x) => /^\d+\.(qoreseal|json)$/.test(x))) fs.rmSync(path.join(tmp, f));
  await click("rCommit"); await until(logHas("rlog", "Committed: tx"), "second commit");
  addTx(TX, { sha256: hash3, writer, office });
  await click("rEnv"); await click("rRec");
  let pair = [];
  for (const end = Date.now() + 10000; pair.length < 2 && Date.now() < end; await sleep(100)) pair = fs.readdirSync(tmp).filter((x) => /^\d+\.(qoreseal|json)$/.test(x));
  await setFile("oEnv", path.join(tmp, pair.find((x) => x.endsWith(".qoreseal"))));
  await setFile("oRec", path.join(tmp, pair.find((x) => x.endsWith(".json"))));
  await setFile("oKey", readerKeyPath);
  await until(logHas("olog", `for ${reader.address.slice(0, 10)}`), "reader key");
  await click("oOpen"); await until(`document.getElementById("overdict").textContent.length > 0`, "reader open");
  check((await text("overdict")).includes(`to office ${office}`) && (await text("overdict")).includes("you opened it as a reader"), "use: a reader gets MATCH that says the commit went to the office, not to them");
  await click("oLoad"); await until(logHas("olog", "from the recorded run"), "load recorded");
  await click("oStranger"); if (await until(logHas("overdict", "CANNOT OPEN"), "stranger")) check(true, "use: the recorded testnet letter: a stranger CANNOT OPEN");
  await pageClean("use");

  // /proof with the API up, then down.
  await go("/proof");
  await until(`document.querySelector("#commit .verdict")`, "proof commit");
  check(await js(`document.querySelector("#commit .verdict").classList.contains("ok")`), "proof: recorded commit verdict is green");
  check(await js(`document.getElementById("apiwarn").hidden`), "proof: API warning hidden when the API answers");
  check(await js(`document.querySelectorAll("#m2 tbody tr").length`) === proof.m2.length, "proof: M2 table has every recorded step");
  if (proof.commitV2) check(await js(`!document.getElementById("v2-card").hidden && document.querySelector("#commitV2 .verdict.ok") !== null`), "proof: salted v2 commit verdict is green");
  await pageClean("proof");
  apiUp = false;
  await go("/proof");
  await until(`!document.getElementById("apiwarn").hidden`, "api down banner");
  check(await js(`document.querySelectorAll("#m2 tbody tr").length`) === proof.m2.length, "proof (API down): banner shows, recorded rows still render");
  apiUp = true;
  for (const p of ["/judges", "/nope"]) { await go(p); await pageClean(p); }

  // Feature tests in e2e/*.mjs: each default-exports async (t) => { ... } and uses the helpers below.
  const t = { BASE, CHAIN, PURPOSE, proof, tmp, office, acct, reader, accounts, account, keyFile, openKeyPath, readerKeyPath, readerCardPath,
    txs, addTx, routes, extra, pruned, network, go, click, js, text, until, logHas, setFile, pageClean, check, sleep, cdp,
    setApiUp: (v) => { apiUp = v; } };
  const dir = new URL("./e2e/", import.meta.url);
  // E2E_ONLY=20-ledger.mjs runs one feature file (the core flow above always runs).
  const features = fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith(".mjs") && (!process.env.E2E_ONLY || x === process.env.E2E_ONLY)).sort() : [];
  if (process.env.E2E_ONLY && process.env.E2E_ONLY !== "none" && !features.length) check(false, `E2E_ONLY=${process.env.E2E_ONLY} matched no file in e2e/`);
  for (const f of features) {
    console.log(`---- e2e/${f}`);
    pruned.below = null; network.name = "qorechain-diana";
    try { await (await import(new URL(f, dir))).default(t); } catch (e) { check(false, `e2e/${f} crashed: ${e.stack}`); }
    apiUp = true;
  }
  check(errors.length === 0, `no uncaught page errors${errors.length ? `: ${errors.join(" | ")}` : ""}`);
} catch (e) {
  check(false, `crashed: ${e.stack}`);
} finally {
  ws.close(); server.close();
  const exited = new Promise((ok) => chrome.once("exit", ok));
  chrome.kill();
  await Promise.race([exited, sleep(5000)]);
  // Chrome's helper processes can still be writing to the profile; a leftover temp dir must not fail the run.
  try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* the OS cleans tmp */ }
}
console.log(failures ? `${failures} failed` : "all passed");
process.exit(failures ? 1 : 0);
