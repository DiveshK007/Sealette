// Public testnet REST, with the official second node as fallback (build.qorechain.io/faq). 8 s timeout per node.
const NODES = ["https://api-testnet.qore.host", "https://api-testnet-2.qore.host"];
export async function restGet(path) {
  let last;
  for (const base of NODES) {
    try {
      const r = await fetch(base + path, { signal: AbortSignal.timeout(8000) });
      if (r.ok) return await r.json();
      last = new Error(`HTTP ${r.status}`);
    } catch (e) { last = e; }
  }
  throw last;
}
