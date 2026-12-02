// RecoSeal pure helpers (no network): purpose string, letter hash, commit memo.
import { createHash } from "node:crypto";

export const PURPOSE = "recoseal-letter-v1"; // frozen in docs/decisions.md
export const sha256hex = (bytes) => createHash("sha256").update(bytes).digest("hex");
export const memoFor = (hash) => `${PURPOSE}:${hash}`;
export function hashFromMemo(memo) {
  const m = /^recoseal-letter-v1:([0-9a-f]{64})$/.exec(memo ?? "");
  return m ? m[1] : null;
}
