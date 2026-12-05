#!/usr/bin/env node
// Checks production the way a judge meets it. CI runs it daily and on manual runs (not on push: main can be ahead of a deploy).
//  1. Every file in apps/web at the checked-out commit (main, in CI) is served byte-for-byte: production is that commit, deployed.
//  2. The vercel.json "/(.*)" headers (CSP with Trusted Types and the rest) are on every response.
//  3. Headless Chrome, real testnet API, no stubs: no page errors on any page; /proof re-reads both commits
//     (verdict ok), the addresses and the policy; /ledger lists both commits for the office; the status link says yes.
// Exit 0 = all hold, 1 = something failed. LIVE_URL overrides the site, CHROME_PATH the browser.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = (process.env.LIVE_URL ?? "https://recoseal.vercel.app").replace(/\/$/, "");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let bad = 0;
const check = (ok, msg) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) bad++; return ok; };
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" });
const atHead = (f) => JSON.parse(git("show", `HEAD:${f}`)); // committed bytes, not the working tree
const objectFormat = git("rev-parse", "--show-object-format").trim();
const blobId = (b) => createHash(objectFormat).update(`blob ${b.length}\0`).update(b).digest("hex");
const get = (u) => fetch(BASE + u, { signal: AbortSignal.timeout(30_000) })
  .then(async (r) => ({ status: r.status, headers: r.headers, body: Buffer.from(await r.arrayBuffer()) }))
  .catch((e) => ({ status: 0, error: e.message }));

// ---- 1 + 2: files and headers ----
const head = git("rev-parse", "--short", "HEAD").trim();
const blobs = new Map(git("ls-tree", "-r", "-z", "HEAD", "--", "apps/web").split("\0").filter(Boolean)
  .map((l) => [l.split("\t")[1].slice("apps/web/".length), l.split("\t")[0].split(" ")[2]])
  .filter(([p]) => !path.basename(p).startsWith("."))); // dotfiles are not served
const files = [...blobs.keys()];
const url = (p) => p === "index.html" ? "/" : p === "404.html" ? "/__live-check-missing-page" : p.endsWith(".html") ? `/${p.slice(0, -5)}` : `/${p}`;
const want = atHead("vercel.json").headers.find((h) => h.source === "/(.*)").headers;
const res = await Promise.all(files.map(async (p) => [p, await get(url(p))]));
const differ = [], headerMiss = new Set();
for (const [p, r] of res) {
  const status = p === "404.html" ? 404 : 200;
  if (r.status !== status || blobId(r.body) !== blobs.get(p)) differ.push(`${url(p)} (HTTP ${r.status}${r.error ? `: ${r.error}` : ""})`);
  if (r.headers) for (const { key, value } of want) if (r.headers.get(key) !== value) headerMiss.add(`${key} on ${url(p)}`);
}
check(!differ.length, differ.length ? `production differs from commit ${head} in ${differ.length} of ${files.length} files: ${differ.slice(0, 6).join(", ")}. If ${head} is newer than the last deploy, deploy it (vercel deploy --prod); otherwise investigate.`
  : `production serves commit ${head}: all ${files.length} files in apps/web match byte for byte`);
check(!headerMiss.size, headerMiss.size ? `headers missing or changed: ${[...headerMiss].slice(0, 6).join(", ")}` : `all ${want.length} vercel.json headers on every response (CSP with Trusted Types included)`);

// ---- 3: real browser, real chain ----
const proof = atHead("apps/web/proof.json");
const { commit, commitV2 } = proof, office = commit.office, writer = commit.writer;
const chromePath = process.env.CHROME_PATH ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable", "/usr/bin/chromium"].find((p) => fs.existsSync(p));
if (!check(!!chromePath, chromePath ? `browser: ${chromePath}` : "Chrome not found: set CHROME_PATH")) process.exit(1);

async function browserChecks() {
  const out = [];
  const L = (ok, msg) => out.push([ok, msg]);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "live-check-"));
  const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${tmp}`, "--no-first-run",
    "--no-default-browser-check", "--disable-gpu", ...(process.platform === "linux" ? ["--no-sandbox"] : []), "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  try {
    const wsUrl = await new Promise((ok, no) => {
      let buf = "";
      chrome.stderr.on("data", (d) => { buf += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf); if (m) ok(m[1]); });
      chrome.on("exit", () => no(new Error(`Chrome exited: ${buf.slice(0, 300)}`)));
    });
    const ws = new WebSocket(wsUrl);
    await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error("DevTools socket failed")); });
    let id = 0; const waiting = new Map(); let errors = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
      if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
      // A failed API call on one node is retried on the other (rest.js), so other-origin network errors are not page errors;
      // a real API failure still fails the /proof and /ledger checks below.
      const net = m.params?.entry?.source === "network" && !(m.params.entry.url ?? "").startsWith(BASE);
      if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && !net) errors.push(`${m.params.entry.text} ${m.params.entry.url ?? ""}`.trim());
    };
    // A command a crashed tab never answers rejects after 60 s, so the catch and the retry below still run.
    const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
      const i = ++id, t = setTimeout(() => { waiting.delete(i); no(new Error(`DevTools ${method} got no reply in 60 s`)); }, 60_000);
      waiting.set(i, (m) => { clearTimeout(t); ok(m); });
      ws.send(JSON.stringify({ id: i, method, params, sessionId }));
    });
    const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank" });
    const { result: { sessionId: S } } = await send("Target.attachToTarget", { targetId, flatten: true });
    for (const d of ["Page", "Runtime", "Log"]) await send(`${d}.enable`, {}, S);
    const js = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true }, S)).result?.result?.value;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    // Via about:blank, and only the new URL counts: otherwise the previous document can answer "ready".
    const visit = async (u, ready, ms = 90_000) => {
      await send("Page.navigate", { url: "about:blank" }, S);
      for (let n = 0; await js("location.href") !== "about:blank"; n++) { if (n > 100) throw new Error("could not open about:blank"); await sleep(100); }
      errors = [];
      await send("Page.navigate", { url: BASE + u }, S);
      const here = `location.href.startsWith(${JSON.stringify(BASE + u.split("?")[0])})`;
      for (const t0 = Date.now(); Date.now() - t0 < ms;) { await sleep(500); if (await js(`${here} && (${ready})`)) return true; }
      return false;
    };
    const noErrors = (u) => L(!errors.length, `${u}: no page errors${errors.length ? ` (got ${errors.length}: ${errors.slice(0, 2).join(" | ").slice(0, 300)})` : ""}`);

    for (const p of files.filter((f) => f.endsWith(".html") && f !== "404.html").map(url)) {
      L(await visit(p, `document.readyState === "complete"`, 30_000), `${p}: loaded`);
      await sleep(1500); // let start-up scripts run
      if (p !== "/proof" && p !== "/ledger") noErrors(p);
    }

    const link = (sel, tx) => `!!document.querySelector('${sel} a[href*="/tx/${tx}?"]')`; // both pages link each tx to the explorer
    const settled = (sel) => `(!!document.querySelector("${sel} .verdict") || /Not read/.test(document.querySelector("${sel}")?.textContent ?? ""))`;
    L(await visit("/proof", `${settled("#commit")} && ${settled("#commitV2")}
      && document.querySelectorAll("#addrs tr").length === ${Object.keys(proof.addresses).length}
      && [...document.querySelectorAll("#policy [data-k], #addrs td")].every((e) => e.textContent.trim() !== "…")`), "/proof: live reads finished");
    const pr = await js(`({
      warn: !document.querySelector("#apiwarn").hidden,
      v1: !!document.querySelector("#commit .verdict.ok") && ${link("#commit", commit.tx)},
      v2: !!document.querySelector("#commitV2 .verdict.ok") && ${link("#commitV2", commitV2.tx)},
      unread: [...document.querySelectorAll("#policy [data-k], #addrs td")].filter((e) => e.textContent.trim() === "?").length,
      rows: document.querySelectorAll("#addrs tr").length, msg: document.querySelector("#policyMsg").textContent.trim() })`);
    L(pr && !pr.warn, "/proof: no 'Testnet API unreachable' banner");
    L(pr?.v1, `/proof: judged v1 commit ${commit.tx.slice(0, 8)}… re-read and matches the recorded run`);
    L(pr?.v2, `/proof: salted v2 commit ${commitV2.tx.slice(0, 8)}… re-read and matches the recorded run`);
    L(pr?.rows === Object.keys(proof.addresses).length && pr?.unread === 0 && !pr?.msg,
      `/proof: ${pr?.rows} addresses and the policy read live (${pr?.unread} values unread${pr?.msg ? `; "${pr.msg}"` : ""})`);
    noErrors("/proof");

    const ledgerDone = `document.querySelector("#results")?.getAttribute("aria-busy") === "false" && /\\S/.test(document.querySelector("#status")?.textContent ?? "") && !/^Reading/.test(document.querySelector("#status").textContent)`;
    L(await visit(`/ledger?office=${office}`, ledgerDone), "/ledger: office inbox read finished");
    const led = await js(`({ status: document.querySelector("#status").textContent.trim(),
      v1: ${link("#rows", commit.tx)}, v2: ${link("#rows", commitV2.tx)} })`);
    L(led?.v1 && led?.v2, `/ledger: both recorded commits listed for the office ("${led?.status?.slice(0, 160)}")`);
    noErrors("/ledger");

    L(await visit(`/ledger?office=${office}&writer=${writer}`, `${ledgerDone} && /committed a letter to|No commit|not found/i.test(document.body.innerText)`),
      "/ledger status link: read finished");
    const yes = await js(`(document.body.innerText.match(/Yes — \\S+ committed a letter to/) ?? [""])[0]`);
    L(!!yes, `/ledger status link: ${yes ? `"${yes}"` : "no 'Yes — … committed a letter to' line"}`);
    noErrors("/ledger?writer");
    ws.close();
  } catch (e) { L(false, `browser check crashed: ${e.message}`); }
  finally { chrome.kill(); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} }
  return out;
}

// The public testnet API has slow moments: retry the browser part once before calling it a failure.
let results = await browserChecks();
if (results.some(([ok]) => !ok)) {
  console.log(`(browser checks: ${results.filter(([ok]) => !ok).length} failed; retrying once in 60 s)`);
  await new Promise((r) => setTimeout(r, 60_000));
  results = await browserChecks();
}
for (const [ok, msg] of results) check(ok, msg);
console.log(bad ? `${bad} check(s) failed on ${BASE}` : `production ${BASE} holds`);
process.exit(bad ? 1 : 0);
