// /use: seal to real on-chain keys, open with your own decrypt-only key file. Everything runs in this tab.
import { open, envelopeToText, envelopeFromText, sealKeysFromSeed, sealToAddresses, fetchKemKey } from "./qoreseal.js";
import { REST, restFetch, restGet } from "./rest.js";
import { CHAIN, PURPOSE, $, enc, dec, hex, sha, concat, frameLetter, parsePayload, commitmentOf, memoHash, say } from "./letter.js";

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
$("rSeal").onclick = async () => {
  $("rlog").replaceChildren(); sealed = null; $("rEnv").disabled = $("rRec").disabled = true;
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
    for (const r of list) {
      r.card = await fetch(`/cards/${r.address}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      const kem = await fetchKemKey({ rest: REST, fetch: restFetch, address: r.address });
      if (!kem.registered) throw new Error(`${r.role} ${short(r.address)} has no ML-KEM-1024 key on chain`);
      log("rlog", "ok", `${r.role} ${short(r.address)}: ML-KEM-1024 key on chain, ${kem.publicKey.length} bytes, registered at block ${kem.registeredHeight}${r.card ? "; recipient card published" : "; no recipient card published"}`);
    }
    const mode = list.every((r) => r.card) ? "hybrid" : "mlkem";
    const letter = enc.encode($("rLetter").value);
    const salt = crypto.getRandomValues(new Uint8Array(32));
    // Throws CARD_INVALID if a card does not match the ML-KEM and ML-DSA-87 keys on chain.
    const envelope = await sealToAddresses({
      rest: REST, fetch: restFetch, chainId: CHAIN, purpose: PURPOSE, mode,
      recipients: list.map(({ address, card }) => ({ address, card: card ?? undefined })), plaintext: frameLetter(letter, salt),
    });
    const hash = await sha(concat(salt, letter));
    const id = `${Date.now()}`;
    sealed = {
      id, text: envelopeToText(envelope),
      record: { purpose: PURPOSE, version: 2, office: list[0].address, recipients: list.map(({ role, address }) => ({ role, address })), envelope: `${id}.qoreseal`, hash, writer: null, commitTx: null },
    };
    log("rlog", "ok", mode === "hybrid"
      ? `Sealed hybrid (ML-KEM-1024 + X25519) to ${list.length} reader${list.length > 1 ? "s" : ""}: every card checked against the keys on chain. ${envelope.length} bytes.`
      : `Sealed with ML-KEM-1024 only to ${list.length} reader${list.length > 1 ? "s" : ""}: not every recipient has a published card. ${envelope.length} bytes.`);
    log("rlog", "info", `Commitment sha256(salt||letter) ${hash}. The salt is only inside the envelope.`);
    log("rlog", "info", `Download both files into one folder, then commit from the CLI: node recoseal.mjs commit <writer> ${id}.json`);
    $("rEnv").disabled = $("rRec").disabled = false;
  } catch (e) {
    log("rlog", "bad", `Not sealed: ${e.message}`);
  } finally {
    $("rSeal").disabled = false;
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
  const ok = obj && obj.purpose === PURPOSE && isAddr(obj.office ?? "") && (obj.commitTx == null || /^[0-9A-Fa-f]{64}$/.test(obj.commitTx));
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
  const m = tx.tx?.body?.messages?.[0] ?? {};
  const onchain = memoHash(tx.tx?.body?.memo);
  const route = m.to_address === st.record.office && (!st.record.writer || m.from_address === st.record.writer);
  log("olog", route && tx.tx_response?.code === 0 ? "ok" : "bad", `Commit tx in block ${tx.tx_response?.height}, code ${tx.tx_response?.code}; ${m.from_address ?? "?"} → ${m.to_address ?? "?"}`);
  if (tx.tx_response?.code !== 0 || !route || !onchain) return verdict("bad", "REFUSED — that tx is not a writer → office Sealette commit.");
  log("olog", "info", `sha256 on chain: ${onchain}`);
  got === onchain
    ? verdict("ok", `MATCH — this is the letter the writer committed (${p.version === 2 ? "salted v2" : "unsalted v1"}).`)
    : verdict("bad", "REFUSED — this letter does not match the writer's on-chain commit.");
}
