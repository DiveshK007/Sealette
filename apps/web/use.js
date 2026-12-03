// /use: seal to real on-chain keys, open with your own decrypt-only key file. Everything runs in this tab.
import { open, seal, envelopeToText, envelopeFromText, sealKeysFromSeed, resolveRecipient, fetchKemKey, MsgSend } from "./qoreseal.js";
import { REST, restFetch, restGet } from "./rest.js";
import { CHAIN, PURPOSE, $, enc, dec, hex, sha, concat, frameLetter, parsePayload, commitmentOf, commitFacts, say } from "./letter.js";

const OPEN_KEY_TYPE = "sealette-open-key-v1"; // same format as apps/seal/letter.mjs openKeyJson
const isAddr = (a) => /^qor1[02-9ac-hj-np-z]{38,58}$/.test(a);
const short = (a) => `${a.slice(0, 10)}…${a.slice(-6)}`;
const log = (list, cls, msg) => say(list, cls, msg, false);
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
};
$("rSeal").onclick = async () => {
  $("rlog").replaceChildren(); sealed = null; $("rEnv").disabled = $("rRec").disabled = $("rCommit").disabled = true;
  const list = [
    { role: "office", address: $("rOffice").value.trim() },
    ...$("rAlso").value.split(",").map((s) => s.trim()).filter(Boolean).map((address) => ({ role: "reader", address })),
    ...($("rRecovery").value.trim() ? [{ role: "recovery", address: $("rRecovery").value.trim() }] : []),
  ];
  const bad = list.find((r) => !isAddr(r.address));
  if (bad) return log("rlog", "bad", `Not a qor1 address (${bad.role}): "${bad.address.slice(0, 64)}"`);
  if (new Set(list.map((r) => r.address)).size !== list.length) return log("rlog", "bad", "List each recipient once.");
  $("rSeal").disabled = true;
  try {
    const resolved = [];
    for (const r of list) {
      r.from = brought.has(r.address) ? "your file" : "this site";
      r.card = brought.get(r.address) ?? await fetch(`/cards/${r.address}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      const kem = await fetchKemKey({ rest: REST, fetch: restFetch, address: r.address });
      if (!kem.registered) throw new Error(`${r.role} ${short(r.address)} has no ML-KEM-1024 key on chain`);
      // A card is checked against the ML-KEM and ML-DSA-87 keys on chain in every mode (throws CARD_INVALID),
      // so one recipient without a card can't switch off the check for the others.
      resolved.push(await resolveRecipient({ rest: REST, fetch: restFetch, chainId: CHAIN, address: r.address, card: r.card ?? undefined, mode: r.card ? "hybrid" : "mlkem" }));
      log("rlog", "ok", `${r.role} ${short(r.address)}: ML-KEM-1024 key on chain, ${kem.publicKey.length} bytes, registered at block ${kem.registeredHeight}${r.card ? `; recipient card from ${r.from}, checked against the chain` : "; no recipient card"}`);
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
    $("rEnv").disabled = $("rRec").disabled = $("rCommit").disabled = false;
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
  const qx = window.qorex?.native;
  if (!qx || !(qx.capabilities?.includes("signAndBroadcast") || typeof qx.signAndBroadcast === "function")) {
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
  } catch (e) {
    $("rCommit").disabled = false;
    log("rlog", "bad", e?.code === 4001 ? "You declined in QoreX. Nothing was sent." : `Not committed: ${e?.message ?? e}`);
  }
};
$("rEnv").onclick = () => sealed && download(`${sealed.id}.qoreseal`, sealed.text);
$("rRec").onclick = () => sealed && download(`${sealed.id}.json`, JSON.stringify(sealed.record, null, 2));

// ---- Open with your key ----
const st = { env: null, record: null, keys: null, who: null };
const verdict = (cls, text) => { $("overdict").className = `verdict ${cls}`; $("overdict").textContent = text; };
const fail = (msg) => log("olog", "bad", msg);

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
const fileText = (input) => input.files[0]?.text();
$("oEnv").onchange = async () => setEnvelope(await fileText($("oEnv")), $("oEnv").files[0].name);
$("oRec").onchange = async () => { try { setRecord(JSON.parse(await fileText($("oRec"))), $("oRec").files[0].name); } catch { fail(`${$("oRec").files[0].name} is not JSON.`); } };
$("oKey").onchange = async () => { try { setKey(JSON.parse(await fileText($("oKey"))), $("oKey").files[0].name); } catch { fail(`${$("oKey").files[0].name} is not JSON.`); } };

$("oLoad").onclick = async () => {
  try {
    const p = await fetch("/proof.json").then((r) => r.json());
    const name = p.commit?.record;
    if (!name) return fail("No recorded letter is published.");
    const [rec, env] = await Promise.all([fetch(`/letters/${name}`).then((r) => r.json()), fetch(`/letters/${name.replace(/\.json$/, ".qoreseal")}`).then((r) => r.text())]);
    setRecord(rec, "from the recorded run"); setEnvelope(env, "from the recorded run");
  } catch { fail("Could not load the recorded letter."); }
};
$("oStranger").onclick = () => {
  st.keys = [sealKeysFromSeed(crypto.getRandomValues(new Uint8Array(32)))]; st.who = "a stranger";
  log("olog", "info", "Fresh random key made in this tab: you are a stranger to this letter.");
  openAndCheck();
};
$("oOpen").onclick = () => openAndCheck();

async function openAndCheck() {
  $("overdict").className = "verdict"; $("overdict").textContent = "";
  if (!st.env || !st.record || !st.keys) return fail(`Still needed: ${[!st.env && "envelope", !st.record && "record", !st.keys && "open key"].filter(Boolean).join(", ")}.`);
  let pt = null;
  for (const keys of st.keys) { try { pt = open({ chainId: CHAIN, purpose: PURPOSE, envelope: st.env, keys }); break; } catch { /* next key */ } }
  if (!pt) return verdict("bad", `CANNOT OPEN — ${st.who === "a stranger" ? "a stranger" : "this key"} is not one the letter was sealed to.`);
  const p = parsePayload(pt);
  const role = st.record.recipients?.find((r) => r.address === st.who)?.role ?? (st.who === st.record.office ? "office" : "a reader");
  log("olog", "ok", `Opened as ${role} (${p.version === 2 ? "salted v2" : "unsalted v1"}): “${dec.decode(p.letter).slice(0, 400)}”`);
  if (p.version === 2) log("olog", "info", `Salt from the envelope (not on chain): ${hex(p.salt)}`);
  const got = await commitmentOf(p);
  log("olog", "info", `Commitment of this letter: ${got}`);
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
  // The record is not trusted: say who signed the commit and to whom, and whether that office is this key.
  const toYou = st.who === f.to;
  verdict("ok", `MATCH (${p.version === 2 ? "salted v2" : "unsalted v1"}) — committed by ${f.from} to ${toYou ? "you, the office" : `office ${f.to}`}, block ${f.height}.${toYou ? "" : " Your key is not that office's: you opened it as a reader."} Check the writer is the person you expect.`);
}
