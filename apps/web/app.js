import { generateSealKeys, seal, open } from "./qoreseal.js";
import { restGet } from "./rest.js";
import { CHAIN, PURPOSE, $, enc, dec, sha, concat, frameLetter, parsePayload, commitFacts, say } from "./letter.js";

const tryOpen = (keys, envelope) => { try { return open({ chainId: CHAIN, purpose: PURPOSE, envelope, keys }); } catch { return null; } };

// ---- Try it (local) ----
// One envelope, several readers: the office always, the candidate and a recovery key if ticked. Eve is never one.
const READERS = { office: "Office", candidate: "Candidate", recovery: "Recovery key" };
let keys = {}, readers = [], envelope, committed;
$("seal").onclick = async () => {
  keys = { office: generateSealKeys(), eve: generateSealKeys() };
  if ($("withCandidate").checked) keys.candidate = generateSealKeys();
  if ($("withRecovery").checked) keys.recovery = generateSealKeys();
  readers = Object.keys(READERS).filter((r) => keys[r]);
  const pt = enc.encode($("letter").value);
  const salt = crypto.getRandomValues(new Uint8Array(32));
  envelope = seal({ chainId: CHAIN, purpose: PURPOSE, recipients: readers.map((r) => keys[r]), plaintext: frameLetter(pt, salt) });
  committed = await sha(concat(salt, pt));
  const raw = await sha(pt);
  $("hash").textContent = committed; $("hashline").hidden = false;
  for (const id of ["openOffice", "openEve", "tamper", "swap"]) $(id).disabled = false;
  $("openCandidate").disabled = !keys.candidate; $("openRecovery").disabled = !keys.recovery;
  say("trylog", "info", `Sealed ${pt.length} bytes to ${readers.map((r) => READERS[r].toLowerCase()).join(", ")} (ML-KEM-1024 + X25519, one envelope). Public commitment sha256(salt||letter) ${committed.slice(0, 16)}… is not sha256(letter) ${raw.slice(0, 16)}…. Salt stays in the envelope. Not on chain.`);
};
async function opens(who, env, label) {
  const pt = tryOpen(keys[who], env);
  if (!pt) return say("trylog", "bad", `${label}: could not open it — REFUSED`);
  const parsed = parsePayload(pt);
  const material = parsed.version === 2 ? concat(parsed.salt, parsed.letter) : parsed.letter;
  const h = await sha(material);
  const text = dec.decode(parsed.letter).slice(0, 90);
  if (h === committed) say("trylog", "ok", `${label}: opened “${text}” — commitment MATCH`);
  else say("trylog", "bad", `${label}: opened, but commitment ${h.slice(0, 16)}… ≠ ${committed.slice(0, 16)}… — REFUSED`);
}
$("openOffice").onclick = () => opens("office", envelope, "Office");
$("openCandidate").onclick = () => opens("candidate", envelope, "Candidate");
$("openRecovery").onclick = () => opens("recovery", envelope, "Recovery key");
$("openEve").onclick = () => tryOpen(keys.eve, envelope)
  ? say("trylog", "bad", "Eve opened it (should never happen)")
  : say("trylog", "ok", "Eve: CANNOT OPEN — she holds none of the keys this letter was sealed to");
$("tamper").onclick = () => {
  const t = envelope.slice(); t[t.length - 20] ^= 1;
  tryOpen(keys.office, t) ? say("trylog", "bad", "Tampered envelope opened (should never happen)")
    : say("trylog", "ok", "One bit flipped: the envelope no longer opens — REFUSED");
};
$("swap").onclick = () => {
  const other = enc.encode("To the Admissions Office: I do NOT recommend A. Student. Swapped letter.");
  const salt = crypto.getRandomValues(new Uint8Array(32));
  say("trylog", "info", "Writer seals a different letter to the same readers, pointing at the old commit…");
  opens("office", seal({ chainId: CHAIN, purpose: PURPOSE, recipients: readers.map((r) => keys[r]), plaintext: frameLetter(other, salt) }), "Swapped letter");
};

// ---- Verify (live) ----
let proof = {};
fetch("/proof.json").then((r) => (r.ok ? r.json() : Promise.reject())).then((p) => {
  proof = p;
  if (p.commit) $("vtx").value = p.commit.tx;
  if (p.commitV2?.salt) $("loadV2").hidden = false;
}).catch(() => {});
// Recorded v1 commit: no salt. Salted v2 commit: the public sample's salt from the run log.
const loadSample = (f, c = proof.commit, salt = "") => {
  if (c) $("vtx").value = c.tx;
  $("vsalt").value = salt;
  return fetch(`/samples/${f}`).then((r) => (r.ok ? r.text() : Promise.reject())).then((t) => ($("vletter").value = t)).catch(() => say("vlog", "bad", "could not load the sample letter — click again to retry"));
};
$("loadSample").onclick = () => loadSample("letter.txt");
$("loadSwapped").onclick = () => loadSample("swapped.txt");
$("loadV2").onclick = () => loadSample("letter.txt", proof.commitV2, proof.commitV2?.salt ?? "");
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
  try { body = await restGet(`/cosmos/tx/v1beta1/txs/${tx}`); }
  catch (e) { return say("vlog", "bad", `Could not read that tx from testnet REST (${e.message}). Check the hash, or try again in a minute.`); }
  const f = commitFacts(body), memo = body.tx?.body?.memo ?? "";
  const onchain = f.hash;
  say("vlog", f.ok && f.msgSend && f.hybrid ? "ok" : "bad", `tx in block ${f.height}, code ${body.tx_response?.code}; from ${f.from} to ${f.to}; ${f.hybrid ? "hybrid-signed (ML-DSA-87 layer present)" : "no ML-DSA-87 hybrid layer"}`);
  if (!onchain) return say("vlog", "bad", `memo is not a Sealette commit (prefix recoseal-letter-v1): "${memo.slice(0, 80)}"`);
  if (!f.ok || !f.msgSend || !f.hybrid) { $("verdict").textContent = "REFUSED — that tx is not a hybrid-signed Sealette commit."; return $("verdict").classList.add("bad"); }
  say("vlog", "info", `sha256 on chain:     ${onchain}`);
  const v2 = salted && onchain === salted;
  const v1 = onchain === raw;
  const ok = v2 || v1;
  const by = ` Committed by ${f.from} to ${f.to}: check that is the writer you expect.`;
  $("verdict").textContent = v2 ? `MATCH — salted v2. The salt came from the envelope, not from the chain.${by}`
    : v1 ? `MATCH — unsalted v1: the memo is sha256(letter), which a short letter can be guessed from.${by}`
    : "REFUSED — this letter does not match the on-chain commit.";
  $("verdict").classList.add(ok ? "ok" : "bad");
};
