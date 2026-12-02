import { generateSealKeys, seal, open } from "./qoreseal.js";

const REST = "https://api-testnet.qore.host", CHAIN = "qorechain-diana", PURPOSE = "recoseal-letter-v1";
const MAGIC = new Uint8Array([0x53, 0x45, 0x41, 0x4c, 0x32, 0x02]); // SEAL2\x02, same as apps/seal/letter.mjs
const $ = (id) => document.getElementById(id);
const enc = new TextEncoder(), dec = new TextDecoder();
const sha = async (b) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map((x) => x.toString(16).padStart(2, "0")).join("");
const concat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
const frameLetter = (letter, salt) => concat(MAGIC, salt, letter);
const parsePayload = (bytes) => {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u.length >= 38 && MAGIC.every((b, i) => u[i] === b)) return { version: 2, salt: u.slice(6, 38), letter: u.slice(38) };
  return { version: 1, salt: null, letter: u };
};
const say = (list, cls, msg) => { const li = document.createElement("li"); li.className = cls; li.textContent = msg; $(list).prepend(li); };
const tryOpen = (keys, envelope) => { try { return open({ chainId: CHAIN, purpose: PURPOSE, envelope, keys }); } catch { return null; } };

// ---- Try it (local) ----
let office, eve, envelope, committed;
$("seal").onclick = async () => {
  office = generateSealKeys(); eve = generateSealKeys();
  const pt = enc.encode($("letter").value);
  const salt = crypto.getRandomValues(new Uint8Array(32));
  envelope = seal({ chainId: CHAIN, purpose: PURPOSE, recipients: [office], plaintext: frameLetter(pt, salt) });
  committed = await sha(concat(salt, pt));
  const raw = await sha(pt);
  $("hash").textContent = committed; $("hashline").hidden = false;
  for (const id of ["openOffice", "openEve", "tamper", "swap"]) $(id).disabled = false;
  say("trylog", "info", `Sealed ${pt.length} bytes (ML-KEM-1024 + X25519). Public commitment sha256(salt||letter) ${committed.slice(0, 16)}… is not sha256(letter) ${raw.slice(0, 16)}…. Salt stays in the envelope. Not on chain.`);
};
async function officeOpens(env, label) {
  const pt = tryOpen(office, env);
  if (!pt) return say("trylog", "bad", `${label}: the office could not open it — REFUSED`);
  const parsed = parsePayload(pt);
  const material = parsed.version === 2 ? concat(parsed.salt, parsed.letter) : parsed.letter;
  const h = await sha(material);
  const text = dec.decode(parsed.letter).slice(0, 90);
  if (h === committed) say("trylog", "ok", `${label}: opened “${text}” — commitment MATCH`);
  else say("trylog", "bad", `${label}: opened, but commitment ${h.slice(0, 16)}… ≠ ${committed.slice(0, 16)}… — REFUSED`);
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
  const salt = crypto.getRandomValues(new Uint8Array(32));
  say("trylog", "info", "Writer seals a different letter to the same office, pointing at the old commit…");
  officeOpens(seal({ chainId: CHAIN, purpose: PURPOSE, recipients: [office], plaintext: frameLetter(other, salt) }), "Swapped letter");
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
  const letterBytes = enc.encode($("vletter").value);
  const raw = await sha(letterBytes);
  const saltHex = ($("vsalt")?.value ?? "").trim();
  let salted = null;
  if (saltHex) {
    if (!/^[0-9a-fA-F]{64}$/.test(saltHex)) return say("vlog", "bad", "Salt must be 64 hex characters (32 bytes), or leave it empty for the recorded unsalted commit.");
    const salt = new Uint8Array(32);
    for (let i = 0; i < 32; i++) salt[i] = Number.parseInt(saltHex.slice(i * 2, i * 2 + 2), 16);
    salted = await sha(concat(salt, letterBytes));
  }
  say("vlog", "info", salted ? `sha256(salt||letter): ${salted}` : `sha256 of your letter (unsalted v1): ${raw}`);
  let body;
  try { const r = await fetch(`${REST}/cosmos/tx/v1beta1/txs/${tx}`); if (!r.ok) throw new Error(`HTTP ${r.status}`); body = await r.json(); }
  catch (e) { return say("vlog", "bad", `Could not read the tx from testnet REST (${e.message}).`); }
  const memo = body.tx?.body?.memo ?? "", m = body.tx?.body?.messages?.[0] ?? {};
  const onchain = /^recoseal-letter-v1:([0-9a-f]{64})$/.exec(memo)?.[1];
  say("vlog", body.tx_response?.code === 0 ? "ok" : "bad", `tx in block ${body.tx_response?.height}, code ${body.tx_response?.code}; from ${m.from_address} to ${m.to_address}`);
  if (!onchain) return say("vlog", "bad", `memo is not a Sealette commit (prefix recoseal-letter-v1): "${memo.slice(0, 80)}"`);
  say("vlog", "info", `sha256 on chain:     ${onchain}`);
  const v2 = salted && onchain === salted;
  const v1 = onchain === raw;
  const ok = v2 || v1;
  $("verdict").textContent = v2 ? "MATCH — salted v2. The salt came from the envelope, not from the chain."
    : v1 ? "MATCH — unsalted v1. This is the recorded run: the memo is sha256(letter), which a short letter can be guessed from."
    : "REFUSED — this letter does not match the on-chain commit.";
  $("verdict").classList.add(ok ? "ok" : "bad");
};
