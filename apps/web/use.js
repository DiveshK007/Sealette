// /use: seal to real on-chain keys, open with your own decrypt-only key file. Everything runs in this tab.
import { open, seal, envelopeToText, envelopeFromText, sealKeysFromSeed, resolveRecipient, fetchKemKey, MsgSend } from "./qoreseal.js";
import { REST, restFetch, restGet, listCommits } from "./rest.js";
import { CHAIN, PURPOSE, $, enc, dec, hex, sha, concat, frameLetter, parsePayload, commitmentOf, commitFacts, say, earliestFirst } from "./letter.js";

const OPEN_KEY_TYPE = "sealette-open-key-v1"; // same format as apps/seal/letter.mjs openKeyJson
const isAddr = (a) => /^qor1[02-9ac-hj-np-z]{38,58}$/.test(a);
const short = (a) => `${a.slice(0, 10)}…${a.slice(-6)}`;
const log = (list, cls, msg) => say(list, cls, msg, false);
// Status page for a writer -> office pair: it lists commits, never letters.
const ledgerLink = (writer, office) => `https://recoseal.vercel.app/ledger?${new URLSearchParams({ writer, office })}`;
const download = (name, text) => {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type: "application/octet-stream" })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

// ---- Seal to a real office ----
let sealed = null;
// Cards the user brought (from the office's `seal.mjs register`). Only a shape check here: every card is
// verified against the keys on chain before sealing, and one that doesn't match stops the seal.
const brought = new Map();
$("rCards").onchange = async () => {
  brought.clear();
  for (const f of $("rCards").files) {
    try {
      const c = JSON.parse(await f.text());
      if (c?.version !== 1 || c.chainId !== CHAIN || !isAddr(c.address ?? "") || !c.signature) throw new Error();
      brought.set(c.address, c);
      log("rlog", "info", `Card ${f.name}: ${short(c.address)}. It is checked against the chain when you seal.`);
    } catch { log("rlog", "bad", `${f.name} is not a QoreSeal recipient card for ${CHAIN}.`); }
  }
  scheduleReady();
};
// The recipients typed in the form, in order: office, readers, recovery.
const recipientList = () => [
  { role: "office", address: $("rOffice").value.trim() },
  ...$("rAlso").value.split(",").map((s) => s.trim()).filter(Boolean).map((address) => ({ role: "reader", address })),
  ...($("rRecovery").value.trim() ? [{ role: "recovery", address: $("rRecovery").value.trim() }] : []),
];
// One recipient as sealing sees it, used by sealing and by the readiness lines: its card (your file or this site),
// its ML-KEM-1024 key on chain, and the QoreSeal recipient built from both. A card is checked against the ML-KEM and
// ML-DSA-87 keys on chain in every mode (CARD_INVALID), so one recipient without a card can't switch off the check
// for the others. `problem` is that error: sealing stops on it.
async function readRecipient(r) {
  const from = brought.has(r.address) ? "your file" : "this site";
  const card = brought.get(r.address) ?? await fetch(`/cards/${r.address}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
  const kem = await fetchKemKey({ rest: REST, fetch: restFetch, address: r.address });
  let resolved = null, problem = null;
  if (kem.registered) {
    try { resolved = await resolveRecipient({ rest: REST, fetch: restFetch, chainId: CHAIN, address: r.address, card: card ?? undefined, mode: card ? "hybrid" : "mlkem" }); }
    catch (e) { if (e?.code !== "CARD_INVALID") throw e; problem = e; } // a network fault is not a card refusal
  }
  return { card, from, kem, resolved, problem };
}

// Readiness: one line per recipient, checked on chain when a field changes, so the writer knows before sealing.
let readyRun = 0, readyTimer;
const scheduleReady = () => { clearTimeout(readyTimer); readyTimer = setTimeout(checkReady, 300); };
async function checkReady() {
  const run = ++readyRun;
  const lines = await Promise.all(recipientList().map(async (r) => {
    if (!r.address) return ["bad", `${r.role}: required — type its qor1 address.`];
    if (!isAddr(r.address)) return ["bad", `${r.role} "${r.address.slice(0, 64)}": not a qor1 address.`];
    const who = `${r.role} ${short(r.address)}`;
    try {
      const [x, pq] = await Promise.all([readRecipient(r), restGet(`/qorechain/pqc/v1/account/${r.address}`)]);
      const keys = `ML-DSA-87 key ${pq?.found === true && pq.account?.public_key ? "yes" : "no"} · ML-KEM-1024 key ${x.kem.registered ? `yes (block ${x.kem.registeredHeight})` : "no"}`;
      if (!x.kem.registered) return ["bad", `${who}: not registered — ${keys}. It can't be sealed to until it runs seal.mjs register.`];
      if (x.problem) return ["bad", `${who}: ${keys} · recipient card from ${x.from} refused (${x.problem.message}). Sealing will stop.`];
      return ["ok", `${who}: ready — ${keys} · ${x.card ? `recipient card from ${x.from}, checked against the chain` : "no recipient card, so the letter seals with ML-KEM-1024 only"}.`];
    } catch (e) {
      return ["bad", `${who}: could not read the chain (${e.message}). Try again in a minute.`];
    }
  }));
  if (run !== readyRun) return; // a newer check is on its way
  $("rReady").replaceChildren();
  for (const [cls, msg] of lines) log("rReady", cls, msg);
}
for (const id of ["rOffice", "rAlso", "rRecovery"]) $(id).addEventListener("change", scheduleReady);
checkReady();

// QoreX injects window.qorex, sometimes after the page loads: look now and again shortly after.
const wallet = () => {
  const qx = window.qorex?.native;
  return qx && (qx.capabilities?.includes?.("signAndBroadcast") || typeof qx.signAndBroadcast === "function") ? qx : null;
};
let hasWallet = false;
function detectWallet() {
  if (hasWallet === !!wallet()) return; // act on a change only, so a commit in flight stays disabled
  hasWallet = !hasWallet;
  $("rCommit").textContent = hasWallet ? "Commit with QoreX (experimental)" : "Commit with QoreX";
  $("rQxHint").hidden = hasWallet || !sealed; // the hint points at the CLI line a seal writes below it
  $("rCommit").disabled = !(hasWallet && sealed && !sealed.record.commitTx);
}
detectWallet();
setTimeout(detectWallet, 1500);

$("rSeal").onclick = async () => {
  $("rlog").replaceChildren(); sealed = null; $("rEnv").disabled = $("rRec").disabled = $("rCommit").disabled = true; $("rStatus").hidden = $("rQxHint").hidden = true;
  const list = recipientList();
  const bad = list.find((r) => !isAddr(r.address));
  if (bad) return log("rlog", "bad", `Not a qor1 address (${bad.role}): "${bad.address.slice(0, 64)}"`);
  if (new Set(list.map((r) => r.address)).size !== list.length) return log("rlog", "bad", "List each recipient once.");
  $("rSeal").disabled = true;
  try {
    const resolved = [];
    for (const r of list) {
      const { card, from, kem, resolved: one, problem } = await readRecipient(r);
      if (!kem.registered) throw new Error(`${r.role} ${short(r.address)} has no ML-KEM-1024 key on chain`);
      if (problem) throw problem;
      r.card = card;
      resolved.push(one);
      log("rlog", "ok", `${r.role} ${short(r.address)}: ML-KEM-1024 key on chain, ${kem.publicKey.length} bytes, registered at block ${kem.registeredHeight}${card ? `; recipient card from ${from}, checked against the chain` : "; no recipient card"}`);
    }
    const mode = list.every((r) => r.card) ? "hybrid" : "mlkem";
    const letter = enc.encode($("rLetter").value);
    const salt = crypto.getRandomValues(new Uint8Array(32));
    const recipients = mode === "hybrid" ? resolved : resolved.map(({ mlkemPublicKey }) => ({ mlkemPublicKey }));
    const envelope = seal({ chainId: CHAIN, purpose: PURPOSE, mode, recipients, plaintext: frameLetter(letter, salt) });
    const hash = await sha(concat(salt, letter));
    const id = `${Date.now()}`;
    sealed = {
      id, text: envelopeToText(envelope),
      record: { purpose: PURPOSE, version: 2, office: list[0].address, recipients: list.map(({ role, address }) => ({ role, address })), envelope: `${id}.qoreseal`, hash, writer: null, commitTx: null },
    };
    log("rlog", "ok", mode === "hybrid"
      ? `Sealed hybrid (ML-KEM-1024 + X25519) to ${list.length} reader${list.length > 1 ? "s" : ""}: every card checked against the keys on chain. ${envelope.length} bytes.`
      : `Sealed with ML-KEM-1024 only to ${list.length} reader${list.length > 1 ? "s" : ""}: not every recipient has a card. ${envelope.length} bytes.`);
    log("rlog", "info", `Commitment sha256(salt||letter) ${hash}. The salt is only inside the envelope.`);
    log("rlog", "info", `Next: Commit with QoreX, or download both files into one folder and run  node recoseal.mjs commit <writer> ${id}.json`);
    $("rEnv").disabled = $("rRec").disabled = false;
    $("rCommit").disabled = !hasWallet;
    $("rQxHint").hidden = hasWallet;
  } catch (e) {
    log("rlog", "bad", `Not sealed: ${e.message}`);
  } finally {
    $("rSeal").disabled = false;
  }
};
// Commit through the QoreX wallet (docs: qorechain-docs, qorex/dapp-integration). The wallet builds, hybrid-signs
// (secp256k1 + ML-DSA-87) and broadcasts; the page only passes the message bytes and the memo.
$("rCommit").onclick = async () => {
  if (!sealed || sealed.record.commitTx) return;
  const qx = wallet();
  if (!qx) {
    return log("rlog", "bad", "QoreX wallet not found in this browser. Commit with the CLI instead, or install QoreX and switch it to testnet (diana).");
  }
  $("rCommit").disabled = true;
  try {
    await qx.enable(CHAIN);
    const writer = (await qx.getKey(CHAIN))?.bech32Address;
    if (!isAddr(writer ?? "")) throw new Error("QoreX did not return a qor1 address");
    const value = MsgSend.encode({ fromAddress: writer, toAddress: sealed.record.office, amount: [{ denom: "uqor", amount: "1" }] }).finish();
    log("rlog", "info", `Asking QoreX (${short(writer)}) to sign 1 uqor to the office with memo ${PURPOSE}:${sealed.record.hash.slice(0, 16)}…`);
    const res = await qx.signAndBroadcast({ chainId: CHAIN, messages: [{ typeUrl: "/cosmos.bank.v1beta1.MsgSend", value }], memo: `${PURPOSE}:${sealed.record.hash}` });
    if (res?.code !== 0 || !/^[0-9A-Fa-f]{64}$/.test(res?.txHash ?? "")) throw new Error(`the chain refused it (code ${res?.code})`);
    Object.assign(sealed.record, { writer, commitTx: res.txHash.toUpperCase() });
    log("rlog", res.shield === "shielded" ? "ok" : "bad", `Committed: tx ${res.txHash.slice(0, 16)}…, ${res.shield === "shielded" ? "hybrid-signed (secp256k1 + ML-DSA-87)" : `signature layer reported as "${res.shield}", not hybrid`}. Download the record again: it now names the commit.`);
    $("rStatusUrl").href = $("rStatusUrl").textContent = ledgerLink(writer, sealed.record.office);
    $("rStatus").hidden = false;
  } catch (e) {
    $("rCommit").disabled = false;
    log("rlog", "bad", e?.code === 4001 ? "You declined in QoreX. Nothing was sent." : `Not committed: ${e?.message ?? e}`);
  }
};
$("rEnv").onclick = () => sealed && download(`${sealed.id}.qoreseal`, sealed.text);
$("rRec").onclick = () => sealed && download(`${sealed.id}.json`, JSON.stringify(sealed.record, null, 2));
$("rCopy").onclick = () => navigator.clipboard.writeText($("rStatusUrl").href)
  .then(() => log("rlog", "info", "Status link copied."), () => log("rlog", "bad", "Could not copy: select the link and copy it by hand."));

// ---- Open with your key ----
const st = { env: null, record: null, keys: null, who: null, id: "letter", verified: null };
const verdict = (cls, text) => { $("overdict").className = `verdict ${cls}`; $("overdict").textContent = text; };
const fail = (msg) => log("olog", "bad", msg);
// Any new input makes the last verdict, and the copy it would save, stale.
const clearVerdict = () => { $("overdict").className = "verdict"; $("overdict").textContent = ""; $("oSave").hidden = true; st.verified = null; };

function setEnvelope(text, from) {
  try { st.env = envelopeFromText(text.trim()); log("olog", "info", `Envelope ${from}: ${st.env.length} bytes.`); }
  catch { st.env = null; fail(`${from} is not a QoreSeal envelope.`); }
}
function setRecord(obj, from) {
  // A committed record must name its writer: the commit tx is checked against it, and the verdict shows it.
  const ok = obj && obj.purpose === PURPOSE && isAddr(obj.office ?? "")
    && (obj.recipients == null || (Array.isArray(obj.recipients) && obj.recipients.every((r) => isAddr(r?.address ?? ""))))
    && (obj.commitTx == null || (/^[0-9A-Fa-f]{64}$/.test(obj.commitTx) && isAddr(obj.writer ?? "")));
  st.record = ok ? obj : null;
  ok ? log("olog", "info", `Record ${from}: office ${short(obj.office)}, commit ${obj.commitTx ? `${obj.commitTx.slice(0, 12)}…` : "not sent yet"}.`)
    : fail(`${from} is not a Sealette record.`);
}
function setKey(obj, from) {
  try {
    if (obj?.type !== OPEN_KEY_TYPE || obj.chainId !== CHAIN || !Array.isArray(obj.seeds) || !obj.seeds.length || !obj.seeds.every((s) => /^[0-9a-f]{64}$/.test(s))) throw new Error();
    st.keys = obj.seeds.map((s) => sealKeysFromSeed(Uint8Array.from(s.match(/../g), (b) => Number.parseInt(b, 16))));
    st.who = isAddr(obj.address ?? "") ? obj.address : "this key";
    log("olog", "info", `Open key ${from} for ${isAddr(st.who) ? short(st.who) : st.who}: ${st.keys.length} key${st.keys.length > 1 ? "s" : ""}. Read in this tab only.`);
  } catch { st.keys = null; fail(`${from} is not a ${OPEN_KEY_TYPE} file for ${CHAIN}.`); }
}
// A cancelled file dialog fires change with no file: that input is then empty.
$("oEnv").onchange = async () => {
  clearVerdict();
  const f = $("oEnv").files[0];
  if (!f) { st.env = null; return; }
  // A record names its envelope. One left from before (or from the recorded run) for another letter is set aside.
  if (st.record?.envelope && st.record.envelope !== f.name) {
    log("olog", "info", `The record for ${st.record.envelope} is set aside: it is not for ${f.name}. The commit is looked up on chain instead.`);
    st.record = null; $("oRec").value = "";
  }
  st.id = f.name.replace(/\.[^.]+$/, "");
  setEnvelope(await f.text(), f.name);
};
$("oRec").onchange = async () => {
  clearVerdict();
  const f = $("oRec").files[0];
  if (!f) { st.record = null; return log("olog", "info", "No record: the commit is looked up on chain by this letter's commitment."); }
  try { setRecord(JSON.parse(await f.text()), f.name); } catch { st.record = null; fail(`${f.name} is not JSON.`); }
};
$("oKey").onchange = async () => {
  clearVerdict();
  const f = $("oKey").files[0];
  if (!f) { st.keys = st.who = null; return; }
  try { setKey(JSON.parse(await f.text()), f.name); } catch { st.keys = null; fail(`${f.name} is not JSON.`); }
};

$("oLoad").onclick = async () => {
  clearVerdict(); $("oEnv").value = $("oRec").value = ""; // the recorded pair replaces any chosen files
  try {
    const p = await fetch("/proof.json").then((r) => r.json());
    const name = p.commitV2?.record ?? p.commit?.record; // the salted v2 three-reader letter when published
    if (!name) return fail("No recorded letter is published.");
    const [rec, env] = await Promise.all([fetch(`/letters/${name}`).then((r) => r.json()), fetch(`/letters/${name.replace(/\.json$/, ".qoreseal")}`).then((r) => r.text())]);
    setRecord(rec, "from the recorded run"); setEnvelope(env, "from the recorded run"); st.id = name.replace(/\.json$/, "");
  } catch { fail("Could not load the recorded letter."); }
};
$("oStranger").onclick = () => {
  st.keys = [sealKeysFromSeed(crypto.getRandomValues(new Uint8Array(32)))]; st.who = "a stranger";
  log("olog", "info", "Fresh random key made in this tab: you are a stranger to this letter.");
  openAndCheck();
};
$("oOpen").onclick = () => openAndCheck();

async function openAndCheck() {
  clearVerdict();
  if (!st.env || !st.keys) return fail(`Still needed: ${[!st.env && "envelope", !st.keys && "open key"].filter(Boolean).join(", ")}.`);
  let pt = null;
  for (const keys of st.keys) { try { pt = open({ chainId: CHAIN, purpose: PURPOSE, envelope: st.env, keys }); break; } catch { /* next key */ } }
  if (!pt) return verdict("bad", `CANNOT OPEN — ${st.who === "a stranger" ? "a stranger" : "this key"} is not one the letter was sealed to.`);
  const p = parsePayload(pt);
  const role = st.record && (st.record.recipients?.find((r) => r.address === st.who)?.role ?? (st.who === st.record.office ? "office" : "a reader"));
  log("olog", "ok", `Opened ${role ? `as ${role} ` : ""}(${p.version === 2 ? "salted v2" : "unsalted v1"}): “${dec.decode(p.letter).slice(0, 400)}”`);
  if (p.version === 2) log("olog", "info", `Salt from the envelope (not on chain): ${hex(p.salt)}`);
  const got = await commitmentOf(p);
  log("olog", "info", `Commitment of this letter: ${got}`);
  const c = st.record ? await commitFromRecord(got) : await commitFromSearch(got);
  if (!c) return;
  // Nothing here is trusted: say who signed the commit and to whom, and whether that office is this key. "You, the
  // office" only when the office was named (record or typed): anyone can send a copy of a hash to a key's own address.
  const toYou = !c.inferred && st.who === c.to;
  const to = c.inferred ? `this key's address ${c.to}` : toYou ? "you, the office" : `office ${c.to}`;
  const note = c.inferred ? " If you are a reader, type the office's qor1 and open again: anyone can send a copy of a hash to you."
    : toYou ? "" : " Your key is not that office's: you opened it as a reader.";
  verdict("ok", `MATCH (${p.version === 2 ? "salted v2" : "unsalted v1"}) — committed by ${c.from} to ${to}, block ${c.height}.${note} Check the writer is the person you expect.`);
  st.verified = { letter: dec.decode(p.letter), got, version: p.version, ...c };
  $("oSave").hidden = false;
}

// The record names the commit tx: read it and check it went writer -> office with this letter's hash.
async function commitFromRecord(got) {
  if (!st.record.commitTx) return verdict("bad", "Opened, but there is no commit yet: the writer still has to run node recoseal.mjs commit.");
  let tx;
  try { tx = await restGet(`/cosmos/tx/v1beta1/txs/${st.record.commitTx}`); }
  catch (e) { return fail(`Could not read the commit tx from testnet REST (${e.message}). Try again in a minute.`); }
  const f = commitFacts(tx);
  const route = f.from === st.record.writer && f.to === st.record.office;
  log("olog", f.ok && f.msgSend && f.hybrid && route ? "ok" : "bad", `Commit tx in block ${f.height}, code ${tx.tx_response?.code}; ${f.from ?? "?"} → ${f.to ?? "?"}; ${f.hybrid ? "hybrid-signed (ML-DSA-87 layer present)" : "no ML-DSA-87 hybrid layer"}`);
  if (!f.ok || !f.msgSend || !f.hybrid || !f.hash) return verdict("bad", "REFUSED — that tx is not a hybrid-signed Sealette commit.");
  if (!route) return verdict("bad", "REFUSED — the commit tx is not from the record's writer to the record's office.");
  log("olog", "info", `sha256 on chain: ${f.hash}`);
  if (got !== f.hash) return verdict("bad", "REFUSED — this letter does not match the writer's on-chain commit.");
  return { ...f, tx: st.record.commitTx.toUpperCase(), time: tx.tx_response?.timestamp ?? null };
}

// No record: search the office's commits for this letter's hash. Anyone can copy a hash into a later tx, so the
// earliest block is the commit and the others are listed as copies.
async function commitFromSearch(got) {
  const typed = $("oOffice").value.trim();
  if (typed && !isAddr(typed)) return fail(`Office: "${typed.slice(0, 64)}" is not a qor1 address.`);
  const office = typed || (isAddr(st.who) ? st.who : null);
  if (!office) return fail("No record, and the key file names no address: type the office's qor1 address.");
  let res;
  try { res = await listCommits({ office }); }
  catch (e) { return fail(`Could not search testnet REST (${e.message}). Try again in a minute.`); }
  // API order is newest first; reversed, a copy in the same block as the commit still sorts after it.
  const [first, ...copies] = earliestFirst([...res.commits].reverse().filter((c) => c.hash === got));
  log("olog", "info", `No record: searched ${res.commits.length} Sealette commit${res.commits.length === 1 ? "" : "s"} to ${short(office)} for this commitment.${res.more ? " Only the newest were searched: an older one would not be seen." : ""}`);
  if (!first) {
    return verdict("bad", `${res.more ? "NOT FOUND — no commit of this letter among the newest transfers to" : "NOT COMMITTED YET — no hybrid-signed commit of this letter to"} ${office}.${typed ? "" : " If you are a reader, type the office's qor1 address and open again."}`);
  }
  log("olog", "ok", `Commit tx ${first.tx.slice(0, 16)}… in block ${first.height}; ${first.from} → ${first.to}; hybrid-signed (ML-DSA-87 layer present)`);
  const senders = copies.slice(0, 3).map((c) => c.from).join(", ") + (copies.length > 3 ? ` and ${copies.length - 3} more` : "");
  if (copies.length) log("olog", "bad", `The same hash is also in ${copies.length} later tx${copies.length > 1 ? "s" : ""}, sent by ${senders}. Anyone can copy a hash: the earliest block (${first.height}) is the commit.`);
  return { ...first, inferred: !typed };
}

// A plain-text copy for the holder's files. The salt stays out: with it, anyone could test guesses of the letter.
$("oSave").onclick = () => {
  const v = st.verified;
  if (!v) return;
  download(`${st.id}-verified.txt`, [
    v.letter, "---",
    `Checked with Sealette on QoreChain testnet ${CHAIN}. Test QOR has no value.`,
    `Commitment:   ${v.got}`,
    `Version:      ${v.version === 2 ? "salted v2, sha256(salt || letter)" : "unsalted v1, sha256(letter)"}`,
    `Commit tx:    ${v.tx}  https://explore.qore.network/tx/${v.tx}?network=testnet`,
    `Block:        ${v.height}`,
    ...(v.time ? [`Time:         ${v.time}`] : []),
    `Committed by: ${v.from}`,
    v.inferred ? `To address:   ${v.to} (this key's own; no office was named)` : `To office:    ${v.to}`,
    `Status:       ${ledgerLink(v.from, v.to)}`,
    ...(v.version === 2 ? ["The salt is left out on purpose: sharing it removes the blinding for this letter."] : []),
    "Anyone can send a memo: check the writer is the person you expect.", "",
  ].join("\n"));
};
