import { generateSealKeys, seal, open } from "./qoreseal.js";

const REST = "https://api-testnet.qore.host", CHAIN = "qorechain-diana", PURPOSE = "recoseal-letter-v1";
const $ = (id) => document.getElementById(id);
const enc = new TextEncoder(), dec = new TextDecoder();
const sha = async (b) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
const say = (list, cls, msg) => { const li = document.createElement("li"); li.className = cls; li.textContent = msg; $(list).prepend(li); };
const tryOpen = (keys, envelope) => { try { return open({ chainId: CHAIN, purpose: PURPOSE, envelope, keys }); } catch { return null; } };

// ---- Try it (local) ----
let office, eve, envelope, committed;
$("seal").onclick = async () => {
  office = generateSealKeys(); eve = generateSealKeys();
  const pt = enc.encode($("letter").value);
  envelope = seal({ chainId: CHAIN, purpose: PURPOSE, recipients: [office], plaintext: pt });
  committed = await sha(pt);
  $("hash").textContent = committed; $("hashline").hidden = false;
  for (const id of ["openOffice", "openEve", "tamper", "swap"]) $(id).disabled = false;
  say("trylog", "info", `Sealed ${pt.length} bytes into a ${envelope.length}-byte envelope (ML-KEM-1024 + X25519). Hash committed: ${committed.slice(0, 16)}…`);
};
async function officeOpens(env, label) {
  const pt = tryOpen(office, env);
  if (!pt) return say("trylog", "bad", `${label}: the office could not open it — REFUSED`);
  const h = await sha(pt);
  if (h === committed) say("trylog", "ok", `${label}: opened “${dec.decode(pt).slice(0, 90)}” — hash MATCH`);
  else say("trylog", "bad", `${label}: opened, but sha256 ${h.slice(0, 16)}… ≠ committed ${committed.slice(0, 16)}… — REFUSED`);
}
$("openOffice").onclick = () => officeOpens(envelope, "Office");
$("openEve").onclick = () => tryOpen(eve, envelope)
  ? say("trylog", "bad", "Eve opened it (should never happen)")
  : say("trylog", "ok", "Eve: CANNOT OPEN — she holds none of the keys this letter was sealed to");
$("tamper").onclick = () => {
  const t = envelope.slice(); t[t.length - 20] ^= 1;
  tryOpen(office, t) ? say("trylog", "bad", "Tampered envelope opened (should never happen)")
    : say("trylog", "ok", "One bit flipped: the envelope no longer opens — REFUSED");
};
$("swap").onclick = () => {
  const other = enc.encode("To the Admissions Office: I do NOT recommend A. Student. Swapped letter.");
  say("trylog", "info", "Writer seals a different letter to the same office, pointing at the old commit…");
  officeOpens(seal({ chainId: CHAIN, purpose: PURPOSE, recipients: [office], plaintext: other }), "Swapped letter");
};

// ---- Verify (live) ----
fetch("/proof.json").then((r) => r.json()).then((p) => { if (p.commit) $("vtx").value = p.commit.tx; }).catch(() => {});
const loadSample = (f) => fetch(`/samples/${f}`).then((r) => (r.ok ? r.text() : Promise.reject())).then((t) => ($("vletter").value = t)).catch(() => say("vlog", "bad", "sample not published yet"));
$("loadSample").onclick = () => loadSample("letter.txt");
$("loadSwapped").onclick = () => loadSample("swapped.txt");
$("verifyBtn").onclick = async () => {
  $("vlog").replaceChildren(); $("verdict").textContent = ""; $("verdict").className = "verdict";
  const tx = $("vtx").value.trim();
  if (!/^[0-9A-Fa-f]{64}$/.test(tx)) return say("vlog", "bad", "Enter a 64-character tx hash.");
  const got = await sha(enc.encode($("vletter").value));
  say("vlog", "info", `sha256 of your letter: ${got}`);
  let body;
  try { const r = await fetch(`${REST}/cosmos/tx/v1beta1/txs/${tx}`); if (!r.ok) throw new Error(`HTTP ${r.status}`); body = await r.json(); }
  catch (e) { return say("vlog", "bad", `Could not read the tx from testnet REST (${e.message}).`); }
  const memo = body.tx?.body?.memo ?? "", m = body.tx?.body?.messages?.[0] ?? {};
  const onchain = /^recoseal-letter-v1:([0-9a-f]{64})$/.exec(memo)?.[1];
  say("vlog", body.tx_response?.code === 0 ? "ok" : "bad", `tx in block ${body.tx_response?.height}, code ${body.tx_response?.code}; from ${m.from_address} to ${m.to_address}`);
  if (!onchain) return say("vlog", "bad", `memo is not a RecoSeal commit: "${memo.slice(0, 80)}"`);
  say("vlog", "info", `sha256 on chain:     ${onchain}`);
  const ok = onchain === got;
  $("verdict").textContent = ok ? "MATCH — this is the letter the writer committed." : "REFUSED — this letter does not match the on-chain commit.";
  $("verdict").classList.add(ok ? "ok" : "bad");
};
