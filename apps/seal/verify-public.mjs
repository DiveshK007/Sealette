// Re-check RecoSeal from public REST only (no keys): keys on chain for every address, and the letter commit.
//   node verify-public.mjs [path/to/letter.txt]     (reads ../web/proof.json)
import fs from "node:fs";
import { fetchKemKey } from "@qorechain/qoreseal/network";
import { fetchPqKeyStatus } from "@qorechain/qoresign/network";
import { getJson, REST, c } from "./seal.mjs";
import { sha256hex, hashFromMemo } from "./letter.mjs";

const proof = JSON.parse(fs.readFileSync(new URL("../web/proof.json", import.meta.url), "utf8"));
let bad = 0;
const check = (ok, msg) => { console.log(`${ok ? c.g("ok  ") : c.r("FAIL")} ${msg}`); if (!ok) bad++; };

for (const [name, address] of Object.entries(proof.addresses ?? {})) {
  const kem = await fetchKemKey({ rest: REST, address });
  const pq = await fetchPqKeyStatus({ rest: REST, address });
  if (name === "eve") { console.log(`     eve ${address}: ML-KEM ${kem.registered ? "yes" : "no"} (outsider, not required)`); continue; }
  check(kem.registered && kem.publicKey.length === 1568, `${name} ${address}: ML-KEM-1024 key on chain (${kem.registered ? `${kem.publicKey.length} bytes, block ${kem.registeredHeight}` : "missing"})`);
  check(pq.registered, `${name} ${address}: ML-DSA-87 key on chain`);
}

if (!proof.commit) { check(false, "no letter commit in proof.json yet (run scripts/demo.sh, then node scripts/build-proof.mjs)"); }
else {
  const tx = await getJson(`/cosmos/tx/v1beta1/txs/${proof.commit.tx}`);
  const m = tx?.tx?.body?.messages?.[0];
  const hash = hashFromMemo(tx?.tx?.body?.memo);
  check(tx?.tx_response?.code === 0, `commit tx ${proof.commit.tx} committed (block ${tx?.tx_response?.height})`);
  check(m?.from_address === proof.commit.writer && m?.to_address === proof.commit.office, "commit goes writer -> office");
  check(hash === proof.commit.sha256, `memo hash ${hash} matches proof.json`);
  const letter = process.argv[2];
  if (letter) {
    const got = sha256hex(fs.readFileSync(letter));
    console.log(got === hash ? `${c.g("MATCH")}   ${letter} is the committed letter` : `${c.r("REFUSED")} ${letter} is not the committed letter (${got})`);
    if (got !== hash) bad++;
  }
}
process.exit(bad ? 1 : 0);
