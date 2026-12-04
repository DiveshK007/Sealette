// Public REST path for the recorded commits (needs network; skipped with a reason when the API is unreachable).
import test from "node:test";
import assert from "node:assert/strict";
import { verifyPublic, parseArgs } from "./verify-public.mjs";
import { commitV2, matchLetter, sha256hex } from "./letter.mjs";
import fs from "node:fs";

const proof = JSON.parse(fs.readFileSync(new URL("../web/proof.json", import.meta.url), "utf8"));
const letter = new URL("./samples/letter.txt", import.meta.url);
const swapped = new URL("./samples/swapped.txt", import.meta.url);

async function fetchJson(p) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`https://api-testnet.qore.host${p}`, { headers: { accept: "application/json" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      last = e;
      await new Promise((res) => setTimeout(res, 400 * (i + 1)));
    }
  }
  throw last;
}

test("parseArgs reads a 32-byte salt and leaves the letter path", () => {
  const salt = "11".repeat(32);
  assert.deepEqual(parseArgs(["--salt", salt, "samples/letter.txt"]).letter, "samples/letter.txt");
  assert.equal(parseArgs(["--salt", salt]).salt.length, 32);
  assert.throws(() => parseArgs(["--salt", "abcd"]));
});

// The live test needs the public testnet API. On a network that cannot reach it (offline, or a firewall that
// intercepts TLS), it is skipped with the reason printed, not passed. CI must read the chain: its verify-claims step
// exits 2 ("nothing verified") when the API is unreachable, so a skip here never hides a missing check there.
async function apiReachable() {
  try {
    const r = await fetch("https://api-testnet.qore.host/cosmos/base/tendermint/v1beta1/node_info", { signal: AbortSignal.timeout(8000) });
    return r.ok ? null : `HTTP ${r.status}`;
  } catch (e) { return e.cause?.code ?? e.message; }
}

test("recorded commit is unsalted v1 on public REST; a swapped letter is refused", async (t) => {
  const down = await apiReachable();
  if (down) return t.skip(`public testnet API unreachable from this network (${down}); this check runs in CI`);
  const ok = await verifyPublic({ letterPath: letter, proof, fetchJson });
  assert.equal(ok.bad, 0, ok.lines.join("\n"));
  assert.ok(ok.lines.some((l) => l.startsWith("MATCH unsalted v1")));
  const no = await verifyPublic({ letterPath: swapped, proof, fetchJson });
  assert.ok(no.bad >= 1);
  assert.ok(no.lines.some((l) => l.startsWith("REFUSED")));
  const body = fs.readFileSync(letter);
  assert.equal(sha256hex(body), proof.commit.sha256);
  const salt = Buffer.alloc(32, 5);
  assert.equal(matchLetter(body, proof.commit.sha256, salt).version, 1);
  assert.notEqual(commitV2(salt, body), proof.commit.sha256);
});

test("offline: --salt checks the letter against the salted v2 commit (test data, not a real tx)", async () => {
  const body = fs.readFileSync(letter);
  const salt = Buffer.alloc(32, 9);
  const v2hash = commitV2(salt, body);
  const W = "qor1writer", O = "qor1office";
  const fake = { addresses: {}, commit: { tx: "A".repeat(64), sha256: sha256hex(body), writer: W, office: O }, commitV2: { tx: "B".repeat(64), sha256: v2hash, writer: W, office: O } };
  const memo = { [fake.commit.tx]: fake.commit.sha256, [fake.commitV2.tx]: v2hash };
  const fetchJson = async (p) => {
    const tx = p.split("/").at(-1);
    return { tx: { body: { memo: `recoseal-letter-v1:${memo[tx]}`, messages: [{ "@type": "/cosmos.bank.v1beta1.MsgSend", from_address: W, to_address: O }],
      extension_options: [{ "@type": "/qorechain.pqc.v1.PQCHybridSignature" }] } }, tx_response: { code: 0, height: "1" } };
  };
  const v2 = await verifyPublic({ letterPath: letter, salt, proof: fake, fetchJson });
  assert.equal(v2.bad, 0, v2.lines.join("\n"));
  assert.ok(v2.lines.some((l) => l.startsWith("MATCH salted v2")));
  const wrongSalt = await verifyPublic({ letterPath: letter, salt: Buffer.alloc(32, 1), proof: fake, fetchJson });
  assert.ok(wrongSalt.lines.some((l) => l.startsWith("REFUSED")));
  const v1 = await verifyPublic({ letterPath: letter, proof: fake, fetchJson });
  assert.ok(v1.lines.some((l) => l.startsWith("MATCH unsalted v1")));
});
