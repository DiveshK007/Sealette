// /ledger: office inbox, writer history, status link, letters owed, empty / API-down / Load older, 360 px.
// Bob's two real commits come from the harness stub; everything added here is throwaway test data, removed at the end.
import { randomBytes } from "node:crypto";

export default async (t) => {
  const bob = t.proof.addresses.bob, alice = t.proof.addresses.alice;
  const v1 = t.proof.commit.tx, v2 = t.proof.commitV2.tx;
  const other = t.reader.address, copier = t.account().address, nobody = t.account().address, busy = t.account().address;
  const hx = () => randomBytes(32).toString("hex"), TX = () => randomBytes(32).toString("hex").toUpperCase();
  const added = [];
  const add = (hash, ...a) => { t.addTx(hash, ...a); added.push(hash); return hash; };
  const OTHER = add(TX(), { sha256: hx(), writer: other, office: bob }, "11218500", true, "2026-12-03T20:00:00Z");
  const COPY = add(TX(), { sha256: t.proof.commit.sha256, writer: copier, office: bob }, "11218600", true, "2026-12-03T21:00:00Z");
  const PLAIN = add(TX(), { writer: other, office: bob, memo: "lunch money" }, "11218650", true, "2026-12-03T21:30:00Z");
  const NOHYB = add(TX(), { sha256: hx(), writer: other, office: bob }, "11218700", false, "2026-12-03T22:00:00Z");
  // 205 plain transfers to `busy`, then one real-shaped commit older than all of them: past the first 200 read.
  const DEEP_HASH = hx(), DEEP = add(TX(), { sha256: DEEP_HASH, writer: other, office: busy }, "900000", true, "2026-11-20T10:00:00Z");
  for (let i = 0; i < 205; i++) add(TX(), { writer: other, office: busy, memo: "" }, String(1000000 + i), true, "2026-11-25T10:00:00Z");

  const rows = `[...document.querySelectorAll("#rows tr")]`;
  const rowOf = (tx) => `${rows}.find((r) => r.querySelector("a")?.href.includes(${JSON.stringify(tx)}))`;
  const numOf = (tx) => t.js(`${rowOf(tx)}?.cells[0].textContent`);
  const loaded = (n) => `document.getElementById("results").getAttribute("aria-busy") === "false" && ${rows}.length === ${n}`;
  const lookUp = async (office, writer) => {
    await t.js(`document.getElementById("fOffice").value = ${JSON.stringify(office)}; document.getElementById("fWriter").value = ${JSON.stringify(writer)}`);
    await t.js(`document.getElementById("lookBtn").focus(); document.getElementById("lookBtn").click()`);
  };
  const setOwed = (v) => t.js(`{ const o = document.getElementById("owed"); o.value = ${JSON.stringify(v)}; o.dispatchEvent(new Event("input")); }`);
  const fits = async (what) => t.check(await t.js("document.documentElement.scrollWidth <= innerWidth"),
    `ledger: no horizontal overflow at 360 px, ${what} (${await t.js("document.documentElement.scrollWidth")} vs ${await t.js("innerWidth")})`);

  try {
    // Default: the demo office bob, real chain data (stubbed here), labelled as the demo.
    await t.go("/ledger");
    if (await t.until(loaded(4), "ledger: bob's inbox loads")) {
      t.check(await t.js(`!document.getElementById("demoNote").hidden && location.search === ""`), "ledger: no parameters shows the demo office, labelled, URL left clean");
      const hrefs = await t.js(`${rows}.map((r) => r.querySelector("a").href)`);
      t.check(hrefs.includes(`https://explore.qore.network/tx/${v1}?network=testnet`) && hrefs.includes(`https://explore.qore.network/tx/${v2}?network=testnet`),
        "ledger: bob's two real commits are listed with their real tx hashes and testnet explorer links");
      t.check(!hrefs.some((u) => u.includes(PLAIN) || u.includes(NOHYB)), "ledger: a plain transfer and a commit without the ML-DSA-87 layer are not listed");
      t.check(await numOf(v1) === "1" && await numOf(v2) === "2" && await numOf(OTHER) === "3" && await numOf(COPY) === "4", "ledger: numbered oldest = 1 (v1 #1, v2 #2)");
      t.check(await t.js(`${rows}[0].querySelector("a").href.includes(${JSON.stringify(COPY)})`), "ledger: newest row first");
      t.check(await t.js(`${rowOf(COPY)}.textContent.includes("Copy of #1 — the earliest commit counts")`) && !(await t.js(`${rowOf(v1)}.textContent.includes("Copy")`)),
        "ledger: a later tx with v1's hash from another sender is flagged as a copy of #1; the original is not");
      t.check(await t.js(`${rowOf(v1)}.cells[3].textContent === ${JSON.stringify(alice)} && ${rowOf(v1)}.cells[3].querySelector("[title]").title === ${JSON.stringify(alice)}`),
        "ledger: committed by holds the full writer address (and in the title)");
      t.check(await t.js(`${rowOf(v1)}.cells[1].textContent`) === "2026-12-02 16:18:37 UTC1 day ago", "ledger: UTC time from the tx, age from the latest block time (stub: 2026-12-04 00:00 UTC)");
      t.check(await t.js(`${rows}.every((r) => r.cells[6].textContent === "secp256k1 + ML-DSA-87")`), "ledger: every row shows the hybrid signature pill");
      const sum = await t.text("status");
      t.check(sum.startsWith("3 letter commits from 2 writers, latest at 2026-12-03 20:00:00 UTC.") && sum.includes("1 more is a copy"), `ledger: summary counts commits, writers, latest, copies (${sum})`);
    }
    // Letters owed: received / not yet / bad line; stays out of the URL.
    await setOwed(`Dr Alice — ${alice}\n${other}\nNobody — ${nobody}\nnot an address`);
    const owed = await t.js(`[...document.querySelectorAll("#owedList li")].map((li) => li.className + "|" + li.textContent)`);
    t.check(owed[0]?.startsWith(`ok|Received — Dr Alice (${alice}): 2026-12-03 17:38:05 UTC, block 11218377`) && owed[1]?.startsWith(`ok|Received — ${other}`)
      && owed[2]?.startsWith(`info|Not yet — Nobody (${nobody})`) && owed[3] === "bad|Line 4: no qor1 address found.", `ledger: letters owed ticks received writers, not yet, and bad lines (${owed.join(" / ")})`);
    t.check((await t.text("owedSum")) === "2 of 3 received." && (await t.js("location.search")) === "", "ledger: letters owed summary; the list never goes in the URL");
    await t.pageClean("ledger");

    // Writer history via the form: URL follows.
    await lookUp("", alice);
    if (await t.until(loaded(2), "ledger: writer history")) {
      t.check(await t.js("location.search") === `?writer=${alice}` && await t.js(`document.getElementById("shareUrl").value === location.href`), "ledger: Look up updates the URL and the share link");
      t.check(await t.text("res-h") === "Writer history" && await t.js(`${rows}.every((r) => r.cells[4].textContent === ${JSON.stringify(bob)})`) && await numOf(v2) === "2", "ledger: writer mode lists alice's two commits to bob");
      t.check(await t.js(`document.getElementById("demoNote").hidden`), "ledger: demo label gone after a real look-up");
      t.check(await t.js(`document.activeElement?.id`) === "lookBtn", "ledger: Look up keeps keyboard focus after the read");
    }
    // Copy link: clipboard when allowed, else the link is focused and selected for Ctrl+C.
    await t.js(`navigator.clipboard.writeText = async (s) => { window.__copied = s; }`);
    await t.click("copyBtn");
    if (await t.until(`document.getElementById("copyMsg").textContent === "Link copied."`, "ledger: copy link"))
      t.check(await t.js(`window.__copied === location.href && window.__copied.endsWith("?writer=${alice}")`), "ledger: Copy link puts this view's URL on the clipboard");
    await t.js(`navigator.clipboard.writeText = () => Promise.reject(new Error("denied"))`);
    await t.click("copyBtn");
    if (await t.until(`document.getElementById("copyMsg").textContent.startsWith("Link selected")`, "ledger: copy fallback"))
      t.check(await t.js(`const u = document.getElementById("shareUrl"); document.activeElement === u && u.selectionStart === 0 && u.selectionEnd === u.value.length`),
        "ledger: without clipboard access the link is focused and selected");
    // Writer history of someone who only re-sent alice's v1 hash: a copy, not a letter commit.
    await lookUp("", copier);
    if (await t.until(loaded(1), "ledger: copier's writer history")) {
      t.check(await t.js(`${rowOf(COPY)}.textContent.includes("Copy of block 11155919 by ${alice} — the earliest commit counts.")`), "ledger: writer mode flags a re-sent hash as a copy of the earliest commit (another sender)");
      t.check(await t.text("status") === "No original letter commits: 1 transaction is a copy of an earlier hash.", `ledger: writer mode does not count a copy as a letter commit (${await t.text("status")})`);
    }

    // Status link: yes, copy-only, no.
    await t.go(`/ledger?office=${bob}&writer=${alice}`);
    if (await t.until(`document.getElementById("verdict").textContent.length > 0`, "ledger: status yes"))
      t.check(await t.js(`document.getElementById("verdict").className`) === "verdict ok" && await t.text("verdict") === `Yes — ${alice} committed a letter to ${bob} at 2026-12-03 17:38:05 UTC, block 11218377. 2 letter commits in all.`
        && await t.js(`!document.getElementById("verdictNext").hidden && document.querySelector("#verdictNext a").getAttribute("href") === "/use#open-real"`),
        "ledger: status link says yes, with time and block, and points to /use to open the letter");
    await lookUp(bob, copier);
    if (await t.until(`document.getElementById("verdict").textContent.startsWith("No")`, "ledger: status copy"))
      t.check(await t.text("verdict") === `No — ${copier} only re-sent a hash first committed by ${alice} in block 11155919. The earliest commit counts.` && await t.js(`document.getElementById("verdictNext").hidden`),
        "ledger: a sender of a copied hash gets no, naming the earliest commit");
    await lookUp(bob, nobody);
    if (await t.until(`document.getElementById("verdict").textContent.startsWith("No")`, "ledger: status no"))
      t.check(await t.text("verdict") === `No commit from ${nobody} to ${bob} found in any transaction to this office.` && await t.js(`document.getElementById("tableWrap").hidden`), "ledger: status link says no when nothing was sent");
    t.check(await t.js("location.search") === `?office=${bob}&writer=${nobody}`, "ledger: status mode URL carries both addresses");

    // Empty, invalid input, API down with Retry.
    await lookUp(nobody, "");
    if (await t.until(t.logHas("status", "No Sealette commits"), "ledger: empty"))
      t.check(await t.text("status") === "No Sealette commits to this office yet." && await t.js(`document.getElementById("tableWrap").hidden`), "ledger: empty state for an address with nothing");
    await lookUp("qor1nope", "");
    t.check((await t.text("fErr")).startsWith("Office: not a qor1 address") && await t.js(`document.getElementById("fOffice").getAttribute("aria-invalid")`) === "true"
      && await t.js("location.search") === `?office=${nobody}`, "ledger: a bad address is refused at the form, URL unchanged");
    t.setApiUp(false);
    await t.go(`/ledger?office=${bob}`);
    if (await t.until(`!document.getElementById("errRow").hidden`, "ledger: API down"))
      t.check((await t.text("status")).startsWith("Could not reach the QoreChain testnet API") && await t.js(`document.getElementById("fOffice").value`) === bob && await t.js(`document.getElementById("tableWrap").hidden`)
        && await t.js(`document.getElementById("liveTag").hidden`), "ledger: API down shows a clear message, keeps the form, hides the table and the Live read tag");
    await setOwed(alice);
    t.check(await t.text("owedSum") === "Could not read this office's inbox — press Retry above.", "ledger: letters owed says the inbox could not be read (not 'look up an office first')");
    await t.pageClean("ledger (API down)");
    t.setApiUp(true);
    await t.click("retryBtn");
    if (await t.until(loaded(4), "ledger: retry"))
      t.check(await t.js(`document.getElementById("errRow").hidden && !document.getElementById("liveTag").hidden`) && await t.text("owedSum") === "1 of 1 received.", "ledger: Retry reads the chain again and re-checks letters owed");

    // Load older: 205 plain transfers hide an older commit past the first 200 read.
    await lookUp(busy, "");
    if (await t.until(`!document.getElementById("olderBtn").hidden`, "ledger: load older offered"))
      t.check(await t.text("status") === "No Sealette commits to this office in the latest 200 transactions.", "ledger: never claims absence beyond what was read");
    await t.click("olderBtn");
    if (await t.until(loaded(1), "ledger: older commit found"))
      t.check(await t.js(`${rowOf(DEEP)} !== undefined && document.getElementById("olderBtn").hidden`), "ledger: Load older finds the older commit, then hides");
    await lookUp(busy, nobody);
    if (await t.until(`document.getElementById("verdict").textContent.startsWith("No")`, "ledger: status no, partial read"))
      t.check(await t.text("verdict") === `No commit from ${nobody} to ${busy} found in the latest 200 transactions.` && await t.js(`!document.getElementById("olderBtn").hidden`),
        "ledger: status no names how many transactions were searched");
    // A recent copy of the hidden commit's hash: until the original is read, Yes must say how far back it looked.
    add(TX(), { sha256: DEEP_HASH, writer: copier, office: busy }, "2000000", true, "2026-12-03T23:00:00Z");
    await lookUp(busy, copier);
    if (await t.until(`document.getElementById("verdict").textContent.startsWith("Yes")`, "ledger: status yes, partial read")) {
      t.check((await t.text("verdict")).endsWith("block 2000000. Earliest among the latest 200 transactions read: press Load older to check further back."), "ledger: a Yes from a partial read says so");
      await setOwed(`Copier — ${copier}`);
      t.check((await t.text("owedList")).endsWith("block 2000000 (earliest among the latest 200 transactions read)."), `ledger: letters owed Received says so too (${await t.text("owedList")})`);
    }
    await t.click("olderBtn");
    if (await t.until(`document.getElementById("verdict").textContent.startsWith("No")`, "ledger: status after Load older"))
      t.check(await t.text("verdict") === `No — ${copier} only re-sent a hash first committed by ${other} in block 900000. The earliest commit counts.`, "ledger: Load older turns it into a copy of the older commit");

    // 360 px wide: no horizontal page overflow (the table scrolls inside its box).
    await t.cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
    try {
      await t.go("/ledger");
      if (await t.until(loaded(4), "ledger: 360 px load")) await fits("inbox");
      await lookUp(bob, alice);
      if (await t.until(`document.getElementById("verdict").textContent.startsWith("Yes")`, "ledger: 360 px status")) {
        await setOwed(`Dr Alice — ${alice}\nNobody — ${nobody}\nnot an address`);
        await fits("status verdict and letters owed");
      }
      t.setApiUp(false);
      await lookUp(bob, "");
      if (await t.until(`!document.getElementById("errRow").hidden`, "ledger: 360 px API down")) await fits("API-down message");
      t.setApiUp(true);
      await t.pageClean("ledger (360 px)");
    } finally { await t.cdp("Emulation.clearDeviceMetricsOverride"); }
  } finally {
    for (const hash of added) delete t.txs[hash];
  }
};
