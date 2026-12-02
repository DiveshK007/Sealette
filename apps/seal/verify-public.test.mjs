// Public REST path for the recorded unsalted v1 commit. Needs network.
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

test("recorded commit is unsalted v1 on public REST; a swapped letter is refused", async () => {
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
