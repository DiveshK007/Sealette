import { commitFromResponse, isCommit } from "./letter.js";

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

// One page of a tx search, newest first. The node honours page= and limit= (pagination.* is ignored).
export const searchTxs = (query, page = 1, limit = 50) =>
  restGet(`/cosmos/tx/v1beta1/txs?query=${encodeURIComponent(query)}&order_by=ORDER_BY_DESC&page=${page}&limit=${limit}`);

// Every Sealette commit to an office or from a writer (one of the two required), newest first.
// Reads up to maxPages pages; `more` is true when there may be older ones left.
export async function listCommits({ office, writer, maxPages = 4, limit = 50 } = {}) {
  const query = office ? `transfer.recipient='${office}'` : `message.sender='${writer}'`;
  const rows = [];
  let more = false;
  for (let page = 1; page <= maxPages; page++) {
    const res = await searchTxs(query, page, limit);
    const got = res.tx_responses ?? [];
    rows.push(...got.map(commitFromResponse));
    // A page past the end makes the node answer HTTP 500, so stop at total, not only on a short page.
    more = got.length === limit && page * limit < Number(res.total ?? Infinity);
    if (!more) break;
  }
  const commits = rows.filter(isCommit).filter((c) => (!office || c.to === office) && (!writer || c.from === writer));
  return { commits, more };
}
