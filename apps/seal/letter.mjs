// Sealette letter helpers (no network). Formerly RecoSeal.
// The on-chain memo prefix stays recoseal-letter-v1 so the recorded run still verifies.
import { createHash, randomBytes } from "node:crypto";

export const PURPOSE = "recoseal-letter-v1"; // frozen memo prefix and QoreSeal purpose
export const SALT_BYTES = 32;
// 6 bytes. A payload that starts with this is a salted v2 frame; anything else is the unsalted v1 letter.
export const FRAME_MAGIC = Buffer.from("SEAL2\x02");

export const sha256hex = (bytes) => createHash("sha256").update(bytes).digest("hex");
export const memoFor = (hash) => `${PURPOSE}:${hash}`;

export function hashFromMemo(memo) {
  const m = /^recoseal-letter-v1:([0-9a-f]{64})$/.exec(memo ?? "");
  return m ? m[1] : null;
}

export function newSalt() {
  return randomBytes(SALT_BYTES);
}

// Blinded commitment: sha256(salt || letter). The salt is 32 random bytes and is not the hash input's letter.
export function commitV2(salt, letter) {
  const s = Buffer.from(salt);
  const body = Buffer.from(letter);
  if (s.length !== SALT_BYTES) throw new Error(`salt must be ${SALT_BYTES} bytes`);
  return sha256hex(Buffer.concat([s, body]));
}

export function frameLetter(letter, salt) {
  const s = Buffer.from(salt);
  if (s.length !== SALT_BYTES) throw new Error(`salt must be ${SALT_BYTES} bytes`);
  return Buffer.concat([FRAME_MAGIC, s, Buffer.from(letter)]);
}

export function parsePayload(bytes) {
  const buf = Buffer.from(bytes);
  const head = FRAME_MAGIC.length + SALT_BYTES;
  if (buf.length >= head && buf.subarray(0, FRAME_MAGIC.length).equals(FRAME_MAGIC)) {
    return {
      version: 2,
      salt: Buffer.from(buf.subarray(FRAME_MAGIC.length, head)),
      letter: Buffer.from(buf.subarray(head)),
    };
  }
  return { version: 1, salt: null, letter: buf };
}

export function commitmentFor(parsed) {
  return parsed.version === 2 ? commitV2(parsed.salt, parsed.letter) : sha256hex(parsed.letter);
}

// salt is optional. v2 is checked first when a salt is supplied, then the unsalted v1 hash.
export function matchLetter(letter, memoHash, salt = null) {
  const body = Buffer.from(letter);
  if (salt && commitV2(salt, body) === memoHash) return { ok: true, version: 2 };
  if (sha256hex(body) === memoHash) return { ok: true, version: 1 };
  return { ok: false, version: null };
}

// `seal <writer> <office> <letter> [--also a,b] [--recovery name]`. The office is always the first recipient:
// the commit goes writer -> office. --also adds readers (e.g. the candidate); --recovery adds an institution key.
export function parseSealArgs(argv) {
  const out = { positional: [], also: [], recovery: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--also" || a === "--recovery") {
      const v = argv[++i];
      if (!v || v.startsWith("--")) throw new Error(`${a} needs a name or qor1 address`);
      if (a === "--also") out.also.push(...v.split(",").filter(Boolean));
      else out.recovery = v;
    } else out.positional.push(a);
  }
  return out;
}

// Decrypt-only key file: the 32-byte QoreSeal seeds (one per key index), not the mnemonic.
// It opens letters; it cannot sign transactions or move funds. Same format is read by the website.
export const OPEN_KEY_TYPE = "sealette-open-key-v1";

export function openKeyJson({ chainId, address, seeds }) {
  return { type: OPEN_KEY_TYPE, chainId, address, seeds: seeds.map((s) => Buffer.from(s).toString("hex")) };
}

export function seedsFromOpenKey(obj, chainId) {
  if (obj?.type !== OPEN_KEY_TYPE) throw new Error(`not a ${OPEN_KEY_TYPE} file`);
  if (obj.chainId !== chainId) throw new Error(`key file is for ${obj.chainId}, not ${chainId}`);
  if (!Array.isArray(obj.seeds) || !obj.seeds.length || !obj.seeds.every((s) => /^[0-9a-f]{64}$/.test(s))) throw new Error("seeds must be 64 hex characters each");
  return obj.seeds.map((s) => Buffer.from(s, "hex"));
}

// What a commit tx must be: one MsgSend, hybrid-signed (QoreSign puts the ML-DSA-87 layer in body
// extension_options with this type), memo recoseal-letter-v1:<hash>. Callers compare from/to with who they expect.
export const PQC_HYBRID_TYPE = "/qorechain.pqc.v1.PQCHybridSignature";
export const QOR1 = /^qor1[02-9ac-hj-np-z]{38,58}$/;
export function commitFacts(tx) {
  const body = tx?.tx?.body ?? {};
  const msgs = body.messages ?? [];
  return {
    ok: tx?.tx_response?.code === 0,
    msgSend: msgs.length === 1 && msgs[0]["@type"] === "/cosmos.bank.v1beta1.MsgSend",
    hybrid: (body.extension_options ?? []).some((e) => e?.["@type"] === PQC_HYBRID_TYPE),
    from: msgs[0]?.from_address ?? null,
    to: msgs[0]?.to_address ?? null,
    hash: hashFromMemo(body.memo),
    height: tx?.tx_response?.height ?? null,
  };
}

// The ledger rules below match apps/web/letter.js (parity.test.mjs checks they agree).
// A search result (tx_response) as a commit row: tx hash, block, time, plus commitFacts.
export const commitFromResponse = (r) => ({ tx: r?.txhash ?? null, time: r?.timestamp ?? null, ...commitFacts({ tx: r?.tx, tx_response: r }) });
// A Sealette commit: one hybrid-signed MsgSend with our memo. Anyone can send one: show "committed by <from>".
export const isCommit = (c) => c.ok && c.msgSend && c.hybrid && !!c.hash;
export const earliestFirst = (rows) => [...rows].sort((a, b) => Number(a.height) - Number(b.height));
// Anyone can copy a hash into a later tx: the earliest block is the commit, later ones are copies.
// Give rows oldest first: a same-block tie keeps the input order.
export function pickCommit(rows, hash) {
  const [commit = null, ...copies] = earliestFirst(rows.filter((c) => isCommit(c) && c.hash === hash));
  return { commit, copies };
}
// One page of a tx search, newest first. The node honours page= and limit= (pagination.* is ignored).
export const searchPath = (query, page = 1, limit = 50) =>
  `/cosmos/tx/v1beta1/txs?query=${encodeURIComponent(query)}&order_by=ORDER_BY_DESC&page=${page}&limit=${limit}`;

// Every Sealette commit to an office or from a writer, oldest first. get(path) returns the parsed JSON or null
// (recoseal.mjs passes getJson; tests pass fixtures). more: older transactions were not read.
export async function listCommitsWith(get, { office, writer }, maxPages = 1, limit = 50) {
  const query = office ? `transfer.recipient='${office}'` : `message.sender='${writer}'`;
  const rows = [];
  let more = false;
  for (let page = 1; page <= maxPages; page++) {
    const res = await get(searchPath(query, page, limit));
    if (!res) throw new Error(`tx search failed (page ${page})`);
    const got = res.tx_responses ?? [];
    rows.push(...got.map(commitFromResponse));
    // A page past the end is an error on this node, so stop at total.
    more = got.length === limit && page * limit !== Number(res.total);
    if (!more) break;
  }
  // Newest first (by block, then position in block): reversed, a same-block tie keeps chain order. A tx that lands
  // while paging shifts the pages and can be read twice: keep one, or it would show as a copy of itself.
  const seen = new Set();
  const commits = rows.reverse().filter((c) => isCommit(c) && !seen.has(c.tx) && seen.add(c.tx))
    .filter((c) => (!office || c.to === office) && (!writer || c.from === writer));
  return { commits, more };
}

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
