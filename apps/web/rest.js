// Public testnet REST, with the official second node as fallback (build.qorechain.io/faq). 8 s timeout per node.
const NODES = ["https://api-testnet.qore.host", "https://api-testnet-2.qore.host"];
export const REST = NODES[0];

// fetch-like for the QoreSeal kit: same request on the second node when the first fails or answers 5xx.
export async function restFetch(url, init = {}) {
  let last;
  for (const base of NODES) {
    try {
      const r = await fetch(url.replace(NODES[0], base), { ...init, signal: AbortSignal.timeout(8000) });
      if (r.status < 500) return r;
      last = new Error(`HTTP ${r.status}`);
    } catch (e) { last = e; }
  }
  throw last;
}

// JSON from the first node that answers 2xx (a 404 on one node, e.g. a tx not indexed yet, tries the other).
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
