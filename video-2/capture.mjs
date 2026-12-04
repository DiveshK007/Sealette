// Real captures of the live production site for the Sealette 2.0 film (headless Chrome over CDP, 1440x900 @2x).
// Usage: node capture.mjs <chrome-profile-dir>   -> assets/cap/*.png + assets/cap/captured.json
// Read-only: chain reads and in-browser sealing only. Never clicks "Commit with QoreX"; no transaction is sent.
import { spawn, spawnSync } from "node:child_process"; import fs from "node:fs";
const OUT = new URL("./assets/cap/", import.meta.url).pathname; fs.mkdirSync(OUT, { recursive: true });
const ch = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=0", "--hide-scrollbars", `--user-data-dir=${process.argv[2]}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const u = await new Promise((ok) => { let b = ""; ch.stderr.on("data", (d) => { b += d; const m = /(ws:\/\/\S+)/.exec(b); if (m) ok(m[1]); }); });
const ws = new WebSocket(u); await new Promise((r) => ws.addEventListener("open", r));
let id = 0; const P = new Map(); ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && P.has(m.id)) { P.get(m.id)(m.result ?? m.error); P.delete(m.id); } });
const send = (method, params = {}, s) => new Promise((ok, no) => { const i = ++id; const t = setTimeout(() => no(new Error(`CDP timeout: ${method}`)), 30000); P.set(i, (v) => { clearTimeout(t); ok(v); }); ws.send(JSON.stringify({ id: i, method, params, sessionId: s })); });
const { targetId } = await send("Target.createTarget", { url: "about:blank" });
const { sessionId: S } = await send("Target.attachToTarget", { targetId, flatten: true });
await send("Page.enable", {}, S); await send("Runtime.enable", {}, S);
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }, S);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const js = async (e) => (await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true }, S)).result?.value;
const until = async (e, ms = 45000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(300)) if (await js(e)) return true; return false; };
const B = "https://recoseal.vercel.app", bob = "qor1lcqje9dnsx3n8wpwf7qyq6jg7lzn3rhuxu393d", alice = "qor1eqyqrsettaa7pqtlef72wnqmkpq9mzvy0t5zfv";
const cand = "qor13s3hhjkx2fklvzt8kmu98uqnnukzrmmt2lvjm5", rec = "qor1vrzkvy7a2e07g3vh5t2xm35d93ddusmq8xkur3";
const log = { capturedAt: new Date().toISOString(), viewport: "1440x900 @2x", source: "live production site, real clicks in headless Chrome (capture.mjs)", rects: "CSS px relative to the capture's clip; image px = 2x", shots: [] };
const fails = [];
const step = (m) => console.error(`[${new Date().toISOString().slice(11, 19)}] ${m}`);
const go = async (p) => { step(`go ${p}`); await send("Page.navigate", { url: B + p }, S); await until(`document.readyState === "complete"`, 20000); await sleep(800); };
// Page-coordinate rects (CSS px) of the named selectors.
const rects = (sels) => js(`(${JSON.stringify(sels)}).reduce((o, s) => { const e = document.querySelector(s); if (e) { const r = e.getBoundingClientRect(); o[s] = [Math.round(r.left + scrollX), Math.round(r.top + scrollY), Math.round(r.width), Math.round(r.height)]; } return o; }, {})`);
// Screenshot the page region [y, y + h) at 2x; rects are stored relative to it.
async function shot(file, { url, shows, y = 0, h = 900, fit, sels = [], ok = true, text = {} }) {
  if (fit) h = Math.max(900, (await js(`Math.round(document.querySelector(${JSON.stringify(fit)}).getBoundingClientRect().bottom + scrollY)`)) - y + 48);
  // Make the window as tall as the region, let the layout settle, then measure and capture that same layout.
  // (captureBeyondViewport re-lays a taller page during the capture, so rects measured before it could drift.)
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: y + h, deviceScaleFactor: 2, mobile: false }, S);
  await sleep(600);
  const r = await rects(sels), rel = Object.fromEntries(Object.entries(r).map(([k, [a, b, w, hh]]) => [k, [a, b - y, w, hh]]));
  const { data } = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y, width: 1440, height: h, scale: 1 } }, S);
  const again = await rects(sels);
  const drift = Object.keys(r).filter((k) => Math.abs(r[k][1] - again[k][1]) > 1);
  if (drift.length) { console.log(`FAIL ${file}  layout moved while capturing: ${drift.join(", ")}`); fails.push(file); }
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false }, S);
  fs.writeFileSync(OUT + file, Buffer.from(data, "base64"));
  log.shots.push({ file, url, time: new Date().toISOString(), shows, clip: [0, y, 1440, h], ok, rects: rel, text });
  if (!ok) fails.push(file);
  console.log(`${ok ? "ok  " : "FAIL"} ${file}  ${shows}`);
}
const top = (sel, pad = 24) => js(`Math.max(0, Math.round(document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect().top + scrollY - ${pad}))`);

// /use: Readers + Recovery key typed, readiness lines checked on chain, then sealed in the browser.
await go("/use");
const sealSels = ["#seal-real", "#rOffice", "#rAlso", "#rRecovery", "#rReady", "#rSeal", "#rCommit", "#rlog"];
let y = await top("#seal-real");
await shot("use-seal-0.png", { url: `${B}/use`, shows: "/use 'Seal to a real key' before typing", y, fit: "#seal-real", sels: sealSels });
await js(`for (const [id, v] of [["rAlso", "${cand}"], ["rRecovery", "${rec}"]]) { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); el.dispatchEvent(new Event("blur")); }`);
let ready = await until(`document.querySelectorAll("#rReady li").length === 3 && !/could not read/.test(document.getElementById("rReady").textContent)`);
const readyText = await js(`[...document.querySelectorAll("#rReady li")].map((l) => l.className + " | " + l.textContent)`);
ready = ready && readyText.every((t) => t.includes("ready —"));
await shot("use-seal-1.png", { url: `${B}/use`, shows: "readiness lines after typing the candidate and recovery key (each card checked on chain)", y, fit: "#seal-real", sels: sealSels, ok: ready, text: { readiness: readyText } });
await js(`document.getElementById("rSeal").click()`);
let sealed = await until(`/Sealed|Not sealed/.test(document.getElementById("rlog").textContent)`, 60000);
const sealLine = await js(`[...document.querySelectorAll("#rlog li")].map((l) => l.textContent).find((t) => /Sealed|Not sealed/.test(t)) ?? ""`);
sealed = sealed && sealLine.startsWith("Sealed hybrid (ML-KEM-1024 + X25519) to 3 readers");
await sleep(500);
await js(`(() => { const li = [...document.querySelectorAll("#rlog li")].find((l) => /Sealed|Not sealed/.test(l.textContent)); if (li) li.id = "cap-sealed"; })()`);
await shot("use-seal-2.png", { url: `${B}/use`, shows: "after 'Read keys from chain and seal': sealed in the browser, nothing committed", y, fit: "#seal-real", sels: [...sealSels, "#cap-sealed"], ok: sealed, text: { sealed: sealLine, log: await js(`[...document.querySelectorAll("#rlog li")].map((l) => l.textContent)`) } });

// /use: Open with your key -> recorded letter -> Open as a stranger.
const openSels = ["#open-real", "#oEnv", "#oRec", "#oKey", "#oOpen", "#oLoad", "#oStranger", "#olog", "#overdict"];
y = await top("#open-real");
await shot("use-open-0.png", { url: `${B}/use`, shows: "/use 'Open with your key' panel", y, fit: "#open-real", sels: openSels });
await js(`document.getElementById("oLoad").click()`);
const loaded = await until(`document.getElementById("olog").textContent.includes("from the recorded run")`);
await sleep(400);
await shot("use-open-1.png", { url: `${B}/use`, shows: "recorded letter loaded (envelope + record from the recorded run)", y, fit: "#open-real", sels: openSels, ok: loaded, text: { olog: await js(`document.getElementById("olog").textContent`) } });
await js(`document.getElementById("oStranger").click()`);
const refused = await until(`document.getElementById("overdict").textContent.includes("CANNOT OPEN")`);
await sleep(400);
await shot("use-open-2.png", { url: `${B}/use`, shows: "Open as a stranger -> CANNOT OPEN", y, fit: "#open-real", sels: openSels, ok: refused, text: { verdict: await js(`document.getElementById("overdict").textContent`) } });

// /ledger: bob's inbox, live from chain.
const ledSels = ["#lookup", "#results", "#res-h", "#liveTag", "#status", "#verdict", "#ledgerTable", "#rows", "#basis"];
await go("/ledger");
const rows = await until(`document.getElementById("results")?.getAttribute("aria-busy") === "false" && document.querySelectorAll("#rows tr").length > 0`);
await sleep(600);
await shot("ledger-0.png", { url: `${B}/ledger`, shows: "bob's inbox: the Sealette letter commits read live from chain", y: 0, fit: "#results", sels: ledSels, ok: rows, text: { status: await js(`document.getElementById("status").textContent`), rows: await js(`[...document.querySelectorAll("#rows tr")].map((r) => r.textContent.replace(/\\s+/g, " ").trim())`) } });
const statusUrl = `/ledger?office=${bob}&writer=${alice}`;
await go(statusUrl);
const vd = await until(`document.getElementById("verdict").textContent.length > 0 && document.getElementById("results").getAttribute("aria-busy") === "false"`);
await sleep(600);
const verdictText = await js(`document.getElementById("verdict").textContent`);
await shot("ledger-1.png", { url: B + statusUrl, shows: "candidate status link: the 'Yes — … committed a letter …' verdict", y: 0, fit: "#results", sels: ledSels, ok: vd && verdictText.startsWith("Yes"), text: { verdict: verdictText } });

// /proof#policy: the chain's own PQC policy, read live.
await go("/proof#policy");
const pol = await until(`[...document.querySelectorAll("#policy [data-k]")].every((d) => d.textContent !== "…")`);
const polText = await js(`Object.fromEntries([...document.querySelectorAll("#policy [data-k]")].map((d) => [d.dataset.k, d.textContent]))`);
y = await top("#policy");
await js(`for (const [k, id] of [["hybrid_signature_mode_name", "cap-p-hyb"], ["allow_classical_fallback", "cap-p-fb"]]) document.querySelector('#policy [data-k="' + k + '"]').parentElement.id = id`);
await shot("proof-policy.png", { url: `${B}/proof#policy`, shows: "network policy read live from the chain's REST API", y, h: 1100, sels: ["#policy", "#policy-h", "#cap-p-hyb", "#cap-p-fb", ...Object.keys(polText).map((k) => `#policy [data-k="${k}"]`)], ok: pol && polText.hybrid_signature_mode_name === "required" && polText.allow_classical_fallback === "false", text: { policy: polText, msg: await js(`document.getElementById("policyMsg").textContent`) } });

// /security: top of the page.
await go("/security");
await shot("security-top.png", { url: `${B}/security`, shows: "top of /security", y: 0, h: 900, sels: ["h1"], text: { h1: await js(`document.querySelector("h1")?.textContent ?? ""`) } });
// /security#browser: the CSP paragraph and the Trusted Types line, tagged for the highlight boxes.
await js(`(() => { const ps = [...document.querySelectorAll("#browser .split-copy p")]; ps[0].dataset.cap = "csp"; ps.find((p) => p.textContent.startsWith("Trusted Types")).dataset.cap = "tt";
  const dts = [...document.querySelectorAll("#browser dl.kv dt")]; for (const [t, k] of [["Code", "kv-code"], ["Network", "kv-net"], ["HTML sinks", "kv-tt"]]) { const dt = dts.find((d) => d.textContent === t); dt.dataset.cap = k; dt.nextElementSibling.dataset.cap = k + "-v"; } })()`);
y = await top("#browser", 40);
await shot("security-browser.png", { url: `${B}/security#browser`, shows: "/security 'The browser trust model': strict content policy and Trusted Types", y, fit: "#browser", sels: ["#browser", "#browser-h", "#browser .card", ...["csp", "tt", "kv-code", "kv-code-v", "kv-net", "kv-net-v", "kv-tt", "kv-tt-v"].map((k) => `[data-cap="${k}"]`)], text: { tt: await js(`document.querySelector('[data-cap="tt"]').textContent`), kv: await js(`document.querySelector('[data-cap="kv-tt-v"]').textContent`) } });

// Real CLI output (read-only): bob's inbox, and the public sample letter opened with the local office key.
const SEAL = new URL("../apps/seal/", import.meta.url).pathname;
log.cli = {};
for (const [k, args] of [["inbox", ["inbox", "bob"]], ["open", ["open", "bob", "letters/1796319488113.qoreseal"]]]) {
  const r = spawnSync(process.execPath, ["recoseal.mjs", ...args], { cwd: SEAL, encoding: "utf8", timeout: 120000 });
  const out = (r.stdout + r.stderr).replace(/\x1b\[[0-9;]*m/g, "").trimEnd();
  const keyish = /mnemonic|seed|private|secret/i.test(out); // never put anything that looks like key material on screen
  const ok = !keyish && r.status === 0 && (k === "inbox" ? /#1/.test(out) : /MATCH/.test(out));
  log.cli[k] = { cmd: `node recoseal.mjs ${args.join(" ")}`, cwd: "apps/seal", time: new Date().toISOString(), exit: r.status, ok, out: keyish ? "(withheld: output mentions key material)" : out };
  if (!ok) fails.push(`cli ${k}`);
  console.log(`${ok ? "ok  " : "FAIL"} cli ${k}`);
}
fs.writeFileSync(OUT + "captured.json", JSON.stringify(log, null, 2) + "\n");
// The scenes read capture rects and CLI text from this file (loaded by index.html), so a re-capture re-frames them.
fs.writeFileSync(OUT + "cap.js", `// Generated by capture.mjs from captured.json. Do not edit.\nwindow.CAP = ${JSON.stringify({ shots: Object.fromEntries(log.shots.map((x) => [x.file, x])), cli: log.cli })};\n`);
console.log(fails.length ? `NOT READY: ${fails.join(", ")}` : "all captures show the expected live state");
ch.kill(); process.exit(fails.length ? 1 : 0);
