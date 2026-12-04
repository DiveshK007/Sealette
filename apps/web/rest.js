import { CHAIN, commitFromResponse, isCommit } from "./letter.js";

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

// One page of a tx search on one node, newest first: {ok, body}. The node honours page= and limit= (not pagination.*).
async function searchOn(base, query, page, limit) {
  const r = await fetch(`${base}/cosmos/tx/v1beta1/txs?query=${encodeURIComponent(query)}&order_by=ORDER_BY_DESC&page=${page}&limit=${limit}`,
    { signal: AbortSignal.timeout(8000) });
  return { ok: r.ok, body: await r.json().catch(() => ({})) };
}

// Every Sealette commit to an office or from a writer (one of the two required), newest first, each tx once.
// Reads up to maxPages pages, all from the same node (pages from two nodes could skip or repeat rows); on failure
// it starts again on the other node. `more`: older transactions may be left unread. `prunedBelow`: the public nodes
// no longer serve blocks below this height, so the read covers only blocks from there up.
export async function listCommits({ office, writer, maxPages = 4, limit = 50 } = {}) {
  const base = office ? `transfer.recipient='${office}'` : `message.sender='${writer}'`;
  let last;
  for (const node of NODES) {
    try {
      // The node must serve qorechain-diana, or its search would list another network's txs (same check as the CLI).
      const info = await fetch(`${node}/cosmos/base/tendermint/v1beta1/node_info`, { signal: AbortSignal.timeout(8000) });
      const ib = await info.json().catch(() => ({}));
      if (!info.ok) throw new Error(`could not confirm the node's network${ib?.message ? `: ${ib.message}` : ""}`);
      const net = ib?.default_node_info?.network;
      if (net !== CHAIN) throw new Error(`wrong network: the REST node answers for ${net ?? "an unknown network"}, not ${CHAIN}`);
      let query = base, prunedBelow = null;
      const rows = new Map();
      let more = false;
      for (let page = 1; page <= maxPages; page++) {
        const { ok, body } = await searchOn(node, query, page, limit);
        const low = !ok && prunedBelow === null && /lowest height is (\d+)/.exec(body.message ?? "")?.[1];
        if (low) { prunedBelow = Number(low); query = `${base} AND tx.height>=${low}`; rows.clear(); page = 0; continue; }
        if (!ok) throw new Error(body.message ?? "tx search failed");
        const got = body.tx_responses ?? [];
        for (const r of got) if (!rows.has(r.txhash)) rows.set(r.txhash, commitFromResponse(r)); // pages shift as txs land
        // A page past the end makes the node answer HTTP 500, so stop at total, not only on a short page.
        more = got.length === limit && page * limit < Number(body.total ?? Infinity);
        if (!more) break;
      }
      const commits = [...rows.values()].filter(isCommit).filter((c) => (!office || c.to === office) && (!writer || c.from === writer));
      return { commits, more, prunedBelow };
    } catch (e) { last = e; }
  }
  throw last;
}
