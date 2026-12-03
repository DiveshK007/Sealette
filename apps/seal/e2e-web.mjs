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

// ---- throwaway office account (test data only) ----
const mnemonic = generateMnemonic(wordlist, 256);
const classical = deriveClassicalKey({ mnemonic });
const office = addressFromPublicKey(classical.publicKey, "secp256k1").bech32;
const pq = deriveCanonicalPqKey({ mnemonic, address: office });
const sealKeys = deriveSealKeys({ mnemonic, index: 0 });
const card = signRecipientCard({ chainId: CHAIN, address: office, keys: sealKeys, classicalKey: classical, pqKey: pq });
const openKeyPath = path.join(tmp, "office-open-key.json");
fs.writeFileSync(openKeyPath, JSON.stringify(openKeyJson({ chainId: CHAIN, address: office, seeds: [sealSeedFromMnemonic({ mnemonic, index: 0 })] })));

// ---- stubbed testnet REST ----
const txs = {};
const addTx = (hash, { sha256, writer, office: to }, height = "1") => {
  txs[hash] = { tx: { body: { memo: `${PURPOSE}:${sha256}`, messages: [{ from_address: writer, to_address: to }] } }, tx_response: { code: 0, height } };
};
if (proof.commit) addTx(proof.commit.tx, proof.commit, "11155919");
if (proof.commitV2) addTx(proof.commitV2.tx, proof.commitV2);
function api(url) {
  const p = new URL(url).pathname;
  let m;
  if ((m = /^\/qorechain\/pqc\/v1\/kem\/(.+)$/.exec(p)) && m[1] === office)
    return [200, { found: true, key: { address: office, algorithm_id: 2, algorithm_name: "mlkem1024", public_key: b64(sealKeys.mlkemPublicKey), registered_height: "42" } }];
  if ((m = /^\/qorechain\/pqc\/v1\/account\/(.+)$/.exec(p)) && m[1] === office)
    return [200, { found: true, account: { public_key: b64(pq.publicKey), key_type: "dilithium5", possession_proven: true } }];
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
    if (!apiUp) return cdp("Fetch.failRequest", { requestId, errorReason: "ConnectionRefused" });
    const [status, body] = api(request.url);
    cdp("Fetch.fulfillRequest", { requestId, responseCode: status, responseHeaders: [{ name: "content-type", value: "application/json" }, { name: "access-control-allow-origin", value: "*" }], body: b64(JSON.stringify(body)) });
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
  await click("swap"); await until(logHas("trylog", "Swapped letter: opened, but commitment"), "swap"); check(true, "home: swapped letter is REFUSED");
  await click("loadSample"); await until(`document.getElementById("vletter").value.length > 0`, "sample");
  await click("verifyBtn"); await until(logHas("verdict", "MATCH"), "verify v1");
  check((await text("verdict")).startsWith("MATCH — unsalted v1"), "home: Verify recorded letter: MATCH v1");
  await click("loadSwapped"); await until(`document.getElementById("vletter").value.includes("NOT")`, "swapped sample");
  await click("verifyBtn"); await until(logHas("verdict", "REFUSED"), "verify swapped");
  check(true, "home: Verify swapped letter: REFUSED");
  if (proof.commitV2?.salt) {
    await click("loadV2"); await until(`document.getElementById("vsalt").value.length === 64`, "v2 sample");
    await click("verifyBtn"); await until(logHas("verdict", "MATCH — salted v2"), "verify v2");
    check(true, "home: Verify salted v2 sample: MATCH v2");
  }
  await pageClean("home");

  // /use: seal to the test office's key "on chain", commit (simulated in the stub), open with its key file.
  await go("/use");
  await js(`document.getElementById("rOffice").value = ${JSON.stringify(office)}`);
  await click("rSeal");
  if (!(await until(logHas("rlog", "Sealed hybrid"), "seal to real office"))) console.log(`     log: ${await text("rlog")}`);
  check(await js(logHas("rlog", "registered at block 42; recipient card published")), "use: read the office key from the API and found its card");
  const hash = /sha256\(salt\|\|letter\) ([0-9a-f]{64})/.exec(await text("rlog"))?.[1];
  check(!!hash, "use: shows the salted commitment");
  await click("rEnv"); await click("rRec");
  let files = [];
  for (const end = Date.now() + 10000; files.length < 2 && Date.now() < end; await sleep(100)) files = fs.readdirSync(tmp).filter((f) => /^\d+\.(qoreseal|json)$/.test(f));
  check(files.length === 2, "use: envelope and record download");
  const recPath = path.join(tmp, files.find((f) => f.endsWith(".json")));
  const record = JSON.parse(fs.readFileSync(recPath, "utf8"));
  check(record.hash === hash && record.office === office && record.commitTx === null, "use: record carries the hash and the office, no commit yet");
  // What `recoseal.mjs commit` would do: send the memo tx, write commitTx + writer into the record.
  const TX = "AB".repeat(32), writer = proof.commit?.writer ?? office;
  addTx(TX, { sha256: hash, writer, office });
  fs.writeFileSync(recPath, JSON.stringify({ ...record, commitTx: TX, writer }));
  await setFile("oEnv", path.join(tmp, record.envelope));
  await setFile("oRec", recPath);
  await setFile("oKey", openKeyPath);
  await until(logHas("olog", "Read in this tab only"), "key loaded");
  await click("oOpen");
  await until(`document.getElementById("overdict").textContent.length > 0`, "open");
  check((await text("overdict")).startsWith("MATCH — this is the letter the writer committed (salted v2)"), "use: office key file opens it, chain commit MATCH (v2)");
  check(await js(logHas("olog", "Opened as office")), "use: knows the key belongs to the office");
  await click("oLoad"); await until(logHas("olog", "from the recorded run"), "load recorded");
  await click("oStranger"); await until(logHas("overdict", "CANNOT OPEN"), "stranger");
  check(true, "use: the recorded testnet letter: a stranger CANNOT OPEN");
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
  check(errors.length === 0, `no uncaught page errors${errors.length ? `: ${errors.join(" | ")}` : ""}`);
} catch (e) {
  check(false, `crashed: ${e.stack}`);
} finally {
  ws.close(); server.close();
  const exited = new Promise((ok) => chrome.once("exit", ok));
  chrome.kill();
  await Promise.race([exited, sleep(5000)]);
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(failures ? `${failures} failed` : "all passed");
process.exit(failures ? 1 : 0);
