// Re-read every on-chain fact this repo states from the public QoreChain testnet REST (no keys). Runs in CI.
//   1. The node answers for qorechain-diana.
//   2. Every full tx hash cited in the docs, the site and the evidence logs exists there with code 0.
//   3. Each recorded step's txs have the message types its command sends (register, fund, rotate, seal).
//   4. The facts in docs/claims.json: commit block, memo, sender, receiver, amount, hybrid layer; key heights; PQC policy.
// Exit 0 = all hold, 1 = a claim failed, 2 = the public API could not be reached (nothing was verified).
//   node scripts/verify-claims.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NODES = [process.env.QORE_REST ?? "https://api-testnet.qore.host", "https://api-testnet-2.qore.host"];
const HYBRID = "/qorechain.pqc.v1.PQCHybridSignature";

// Files a juror reads, plus the raw logs. Only full 64-hex upper-case tx hashes count (memo hashes are lower case).
export const SOURCES = ["README.md", "SPEC.md", "PROOF.md", "JUDGE.md", "CHANGELOG.md", "DIFF_FROM_WORKSHOP.md", "ARCHITECTURE.md",
  "DEPLOY_STEPS.md", "docs", "apps/web", "evidence"];
export const txHashesIn = (text) => [...new Set(text.match(/(?<![0-9A-Fa-f])[0-9A-F]{64}(?![0-9A-Fa-f])/g) ?? [])];

// Message types each recorded command may send. A step's txs must only contain these (suffix match on the type URL).
export const STEP_TYPES = [
  [/^node seal\.mjs register /, ["MsgRegisterPQCKey", "MsgRegisterPQCKeyV2", "MsgRegisterKEMKey"]],
  [/^node seal\.mjs fund /, ["MsgSend"]],
  [/^node seal\.mjs rotate /, ["MsgRegisterKEMKey"]],
  [/^node recoseal\.mjs seal /, ["MsgSend"]],
];
export const allowedTypes = (cmd) => STEP_TYPES.find(([re]) => re.test(cmd))?.[1] ?? null;

function files(rel) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return [];
  if (fs.statSync(abs).isFile()) return [abs];
  return fs.readdirSync(abs, { recursive: true }).map((f) => path.join(abs, f))
    .filter((f) => /\.(md|html|json|txt|js)$/.test(f) && !f.includes("node_modules") && !f.endsWith("qoreseal.js") && fs.statSync(f).isFile());
}

async function get(p) {
  let last;
  for (const base of NODES) {
    try {
      const r = await fetch(base + p, { signal: AbortSignal.timeout(15000) });
      const body = await r.json().catch(() => null);
      if (r.ok || r.status === 404) return { status: r.status, body };
      last = new Error(`HTTP ${r.status} ${body?.message ?? ""}`.trim());
    } catch (e) { last = e; }
  }
  throw last;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const claims = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/claims.json"), "utf8"));
  const proof = JSON.parse(fs.readFileSync(path.join(ROOT, "apps/web/proof.json"), "utf8"));
  let bad = 0;
  const check = (ok, msg) => { console.log(`${ok ? "ok  " : "FAIL"} ${msg}`); if (!ok) bad++; };

  let info;
  try { info = await get("/cosmos/base/tendermint/v1beta1/node_info"); }
  catch (e) { console.log(`cannot reach the public testnet API (${e.message}): nothing verified`); process.exit(2); }
  const network = info.body?.default_node_info?.network;
  check(network === claims.chainId, `node network is ${network} (want ${claims.chainId})`);
  if (network !== claims.chainId) process.exit(1);

  // 2 + 3: every cited tx exists with code 0; recorded steps have the right message types.
  const cited = new Map();
  for (const f of SOURCES.flatMap(files)) for (const h of txHashesIn(fs.readFileSync(f, "utf8"))) {
    if (!cited.has(h)) cited.set(h, []);
    cited.get(h).push(path.relative(ROOT, f));
  }
  const stepOf = new Map();
  for (const s of [...proof.m1 ?? [], ...proof.m2 ?? [], ...proof.m3 ?? []]) for (const tx of s.txs ?? []) stepOf.set(tx, s.cmd);
  const txs = new Map();
  for (const [h, where] of [...cited].sort()) {
    const r = await get(`/cosmos/tx/v1beta1/txs/${h}`);
    txs.set(h, r.body);
    const code = r.body?.tx_response?.code;
    check(r.status === 200 && code === 0, `${h.slice(0, 12)}… exists on ${claims.chainId}, code ${code ?? "none"} (cited in ${[...new Set(where)].slice(0, 3).join(", ")}${where.length > 3 ? ", …" : ""})`);
    const cmd = stepOf.get(h), allowed = cmd && allowedTypes(cmd);
    if (allowed && r.status === 200) {
      const types = (r.body.tx?.body?.messages ?? []).map((m) => m["@type"] ?? "");
      check(types.length > 0 && types.every((t) => allowed.some((a) => t.endsWith(`.${a}`))), `${h.slice(0, 12)}… from \`${cmd}\` sends ${types.map((t) => t.split(".").pop()).join(", ")}`);
    }
  }
  for (const s of [...proof.m1 ?? [], ...proof.m2 ?? [], ...proof.m3 ?? []]) for (const tx of s.txs ?? []) check(cited.has(tx), `recorded step tx ${tx.slice(0, 12)}… is cited (PROOF.md / proof.json)`);

  // 4: commits.
  for (const c of claims.commits) {
    const t = txs.get(c.tx) ?? (await get(`/cosmos/tx/v1beta1/txs/${c.tx}`)).body;
    const body = t?.tx?.body ?? {}, m = body.messages?.[0] ?? {};
    check(Number(t?.tx_response?.height) === c.height, `${c.name}: block ${t?.tx_response?.height} (claimed ${c.height})`);
    check(body.memo === c.memo, `${c.name}: memo ${body.memo}`);
    check(body.messages?.length === 1 && m["@type"]?.endsWith(".MsgSend") && m.from_address === c.from && m.to_address === c.to,
      `${c.name}: one MsgSend ${m.from_address} -> ${m.to_address}`);
    check((m.amount ?? []).map((a) => `${a.amount}${a.denom}`).join(",") === c.amount, `${c.name}: amount ${(m.amount ?? []).map((a) => `${a.amount}${a.denom}`).join(",")}`);
    check((body.extension_options ?? []).some((e) => e["@type"] === HYBRID), `${c.name}: hybrid-signed (${HYBRID} present)`);
  }
  // Keys.
  for (const k of claims.kemKeys) {
    const r = await get(`/qorechain/pqc/v1/kem/${k.address}`);
    const h = r.body?.key?.registered_height;
    check(r.body?.found === true && (!k.height || Number(h) === k.height), `${k.who}: ML-KEM-1024 key on chain, block ${h}${k.height ? ` (claimed ${k.height})` : ""}`);
  }
  for (const k of claims.noKemKey) {
    const r = await get(`/qorechain/pqc/v1/kem/${k.address}`);
    check(r.body?.found !== true, `${k.who}: no ML-KEM key on chain`);
  }
  // Network policy shown live on /proof.
  const p = (await get("/qorechain/pqc/v1/params")).body?.params ?? {};
  for (const [k, v] of Object.entries(claims.pqcParams)) check(p[k] === v, `pqc params ${k} = ${JSON.stringify(p[k])} (claimed ${JSON.stringify(v)})`);

  console.log(bad ? `${bad} claim(s) failed` : `all on-chain claims hold (${cited.size} cited txs)`);
  process.exit(bad ? 1 : 0);
}
