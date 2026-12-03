// Letter framing and hashing shared by the home page and /use. Same format as apps/seal/letter.mjs.
export const CHAIN = "qorechain-diana", PURPOSE = "recoseal-letter-v1";
const MAGIC = new Uint8Array([0x53, 0x45, 0x41, 0x4c, 0x32, 0x02]); // SEAL2\x02
export const $ = (id) => document.getElementById(id);
export const enc = new TextEncoder(), dec = new TextDecoder();
export const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
export const sha = async (b) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", b)));
export const concat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
export const frameLetter = (letter, salt) => concat(MAGIC, salt, letter);
export const parsePayload = (bytes) => {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u.length >= 38 && MAGIC.every((b, i) => u[i] === b)) return { version: 2, salt: u.slice(6, 38), letter: u.slice(38) };
  return { version: 1, salt: null, letter: u };
};
export const commitmentOf = (p) => sha(p.version === 2 ? concat(p.salt, p.letter) : p.letter);
export const memoHash = (memo) => /^recoseal-letter-v1:([0-9a-f]{64})$/.exec(memo ?? "")?.[1] ?? null;
// Log line; all text goes in via textContent. top: newest first (button logs), else in order (step logs).
export const say = (list, cls, msg, top = true) => { const li = document.createElement("li"); li.className = cls; li.textContent = msg; top ? $(list).prepend(li) : $(list).append(li); };
