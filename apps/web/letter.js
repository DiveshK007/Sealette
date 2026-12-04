// Letter framing and hashing shared by the home page and /use. Same format as apps/seal/letter.mjs.
export const CHAIN = "qorechain-diana", PURPOSE = "recoseal-letter-v1";
const MAGIC = new Uint8Array([0x53, 0x45, 0x41, 0x4c, 0x32, 0x02]); // SEAL2\x02
export const $ = (id) => document.getElementById(id);
export const enc = new TextEncoder(), dec = new TextDecoder();
export const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha = async (b) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", b)));
export const concat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
export const frameLetter = (letter, salt) => {
  if (salt?.length !== 32) throw new Error("salt must be 32 bytes"); // same rule as apps/seal/letter.mjs
  return concat(MAGIC, salt, letter);
};
export const parsePayload = (bytes) => {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u.length >= 38 && MAGIC.every((b, i) => u[i] === b)) return { version: 2, salt: u.slice(6, 38), letter: u.slice(38) };
  return { version: 1, salt: null, letter: u };
};
export const commitmentOf = (p) => sha(p.version === 2 ? concat(p.salt, p.letter) : p.letter);
export const memoHash = (memo) => /^recoseal-letter-v1:([0-9a-f]{64})$/.exec(memo ?? "")?.[1] ?? null;
// Log line; all text goes in via textContent. top: newest first (button logs), else in order (step logs).
export const say = (list, cls, msg, top = true) => { const li = document.createElement("li"); li.className = cls; li.textContent = msg; top ? $(list).prepend(li) : $(list).append(li); };
// What a commit tx must be: one MsgSend, hybrid-signed (ML-DSA-87 layer in body extension_options), our memo.
// Same as commitFacts in apps/seal/letter.mjs. Callers compare from/to with who they expect.
export const commitFacts = (tx) => {
  const body = tx?.tx?.body ?? {}, msgs = body.messages ?? [];
  return {
    ok: tx?.tx_response?.code === 0,
    msgSend: msgs.length === 1 && msgs[0]["@type"] === "/cosmos.bank.v1beta1.MsgSend",
    hybrid: (body.extension_options ?? []).some((e) => e?.["@type"] === "/qorechain.pqc.v1.PQCHybridSignature"),
    from: msgs[0]?.from_address ?? null, to: msgs[0]?.to_address ?? null,
    hash: memoHash(body.memo), height: tx?.tx_response?.height ?? null,
  };
};

// A search result (tx_response) as a commit row: tx hash, block, time, plus commitFacts.
export const commitFromResponse = (r) => ({ tx: r?.txhash ?? null, time: r?.timestamp ?? null, ...commitFacts({ tx: r?.tx, tx_response: r }) });
// Rows that are Sealette commits: one hybrid-signed MsgSend with our memo. Anyone can send such a memo, so callers
// show "committed by <from>", never "verified writer".
export const isCommit = (c) => c.ok && c.msgSend && c.hybrid && !!c.hash;
// The same hash can be copied into a later tx by anyone: the earliest block is the real commit.
export const earliestFirst = (rows) => [...rows].sort((a, b) => Number(a.height) - Number(b.height));

// qor1 address check: lower-case bech32 with the "qor" prefix and a valid checksum (BIP-173), no dependency.
const BECH32 = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
const polymod = (values) => {
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= GEN[i];
  }
  return chk;
};
export const isQor1 = (a) => {
  if (typeof a !== "string" || !/^qor1[02-9ac-hj-np-z]{38,58}$/.test(a)) return false;
  const hrp = [..."qor"].map((c) => c.charCodeAt(0));
  return polymod([...hrp.map((c) => c >> 5), 0, ...hrp.map((c) => c & 31), ...[...a.slice(4)].map((c) => BECH32.indexOf(c))]) === 1;
};
