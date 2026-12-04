// Re-check Sealette from public REST only (no keys).
// The recorded run is unsalted v1: sha256(letter) equals the memo.
// A salted v2 commit matches only when --salt is the 32 bytes from the opened envelope; with --salt the letter
// is checked against proof.json commitV2 when one is recorded.
//   node verify-public.mjs [--salt <64 hex>] [path/to/letter.txt]
// Exit 0 = MATCH (and every key/commit check passed), 1 = REFUSED or a failed check, 2 = the API could not be reached.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchKemKey } from "@qorechain/qoreseal/network";
import { fetchPqKeyStatus } from "@qorechain/qoresign/network";
import { getJson, REST, c } from "./seal.mjs";
import { matchLetter, commitFacts } from "./letter.mjs";

const proofPath = new URL("../web/proof.json", import.meta.url);

export function parseArgs(argv) {
  let saltHex = null;
  const files = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--salt") saltHex = argv[++i] ?? "";
    else files.push(argv[i]);
  }
  let salt = null;
  if (saltHex != null) {
    if (!/^[0-9a-fA-F]{64}$/.test(saltHex)) throw new Error("--salt must be 64 hex characters (32 bytes)");
    salt = Buffer.from(saltHex, "hex");
  }
  return { salt, letter: files[0] ?? null };
}

export async function verifyPublic({ letterPath, salt = null, proof, fetchJson = getJson, rest = REST } = {}) {
  const lines = [];
  let bad = 0;
  const check = (ok, msg) => { lines.push(`${ok ? "ok" : "FAIL"} ${msg}`); if (!ok) bad++; };
  for (const [name, address] of Object.entries(proof.addresses ?? {})) {
    const kem = await fetchKemKey({ rest, address });
    const pq = await fetchPqKeyStatus({ rest, address });
    if (name === "eve") { lines.push(`note eve ${address}: ML-KEM ${kem.registered ? "yes" : "no"} (outsider, not required)`); continue; }
    check(kem.registered && kem.publicKey.length === 1568, `${name} ${address}: ML-KEM-1024 key on chain (${kem.registered ? `${kem.publicKey.length} bytes, block ${kem.registeredHeight}` : "missing"})`);
    check(pq.registered, `${name} ${address}: ML-DSA-87 key on chain`);
  }
  if (!proof.commit) check(false, "no letter commit in proof.json yet");
  const hashes = {};
  for (const [label, cm] of [["commit", proof.commit], ["salted v2 commit", proof.commitV2]]) {
    if (!cm) continue;
    const f = commitFacts(await fetchJson(`/cosmos/tx/v1beta1/txs/${cm.tx}`));
    const hash = f.hash;
    check(f.ok, `${label} tx ${cm.tx} committed (block ${f.height})`);
    check(f.msgSend && f.hybrid, `${label} is one MsgSend with the ML-DSA-87 hybrid signature layer`);
    check(f.from === cm.writer && f.to === cm.office, `${label} goes writer -> office`);
    check(hash === cm.sha256, `${label} memo hash ${hash} matches proof.json`);
    hashes[label] = hash;
  }
  // With --salt the letter is checked against the salted v2 commit (if recorded), else against the v1 commit.
  const target = salt && hashes["salted v2 commit"] ? hashes["salted v2 commit"] : hashes.commit;
  if (letterPath && target) {
    const body = fs.readFileSync(letterPath);
    const verdict = matchLetter(body, target, salt);
    const label = verdict.version === 1 ? "unsalted v1" : verdict.version === 2 ? "salted v2" : "no match";
    lines.push(verdict.ok ? `MATCH ${label} ${letterPath}` : `REFUSED ${letterPath} (${label})`);
    if (!verdict.ok) bad++;
  }
  return { bad, lines };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    const { salt, letter } = parseArgs(process.argv.slice(2));
    const proof = JSON.parse(fs.readFileSync(proofPath, "utf8"));
    const { bad, lines } = await verifyPublic({ letterPath: letter, salt, proof });
    for (const line of lines) {
      const ok = line.startsWith("ok") || line.startsWith("MATCH") || line.startsWith("note");
      console.log(`${ok ? c.g(line.slice(0, line.indexOf(" "))) : c.r(line.slice(0, line.indexOf(" ")))} ${line.slice(line.indexOf(" ") + 1)}`);
    }
    process.exit(bad ? 1 : 0);
  } catch (e) {
    // A network failure is not a REFUSED: say so, and use a different exit code (2) so scripts can tell them apart.
    if (e.code === "NETWORK_UNAVAILABLE" || /fetch failed|request to .* failed/.test(e.message)) {
      console.error(c.r(`cannot reach the public testnet API from this network (${e.cause?.code ?? e.message}): nothing was verified`));
      console.error("Try another network, or see the CI run of this repo, which re-reads the same data.");
      process.exit(2);
    }
    console.error(c.r(`error: ${e.message}`));
    process.exit(1);
  }
}
