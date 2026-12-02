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
