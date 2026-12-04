// /use 2.0: office readiness, QoreX detection and the status link on the seal side; opening with only the envelope
// and a key (commit found by search, earliest block wins; "you, the office" only when the office is named), a copy
// sent to a reader's own address, a reader with the office typed in, a letter never committed, the verified copy
// (letter + tx, never the salt), and the recorded v2 letter not leaking its record into the next open. 360 px wide.
// Fix round: a record without commitTx is found by search; a typed office the record contradicts is refused; a record
// naming a later copy (other sender: REFUSED, same writer: the earliest tx); a commit and its copy in one block;
// partial reads (pruned history, more than 500 transfers) never give a plain MATCH or a saved copy, and a REFUSED
// from one says so; a failed office search (copy check could not run); checksum typos (field, card, record, key
// file); a stranger open keeps the chosen key; an input changed mid-search drops that open's result; focus after
// Seal and Commit; the Next line and a late QoreX wallet.
import fs from "node:fs";
import path from "node:path";

export default async (t) => {
  const { office, reader, tmp } = t;
  const wait = async (name) => {
    const f = path.join(tmp, name);
    for (const end = Date.now() + 10000; Date.now() < end; await t.sleep(100)) if (fs.existsSync(f) && fs.statSync(f).size) return fs.readFileSync(f, "utf8");
    t.check(false, `timed out: download ${name}`);
    return "";
  };
  const set = (id, v) => t.js(`(e => { e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event("change")); })(document.getElementById(${JSON.stringify(id)}))`);
  const lastId = async () => /commit <writer> (\d+)\.json/.exec(await t.text("rlog"))?.[1];
  const commitment = async () => /sha256\(salt\|\|letter\) ([0-9a-f]{64})/.exec(await t.text("rlog"))?.[1];
  const seal = async (what) => {
    await t.click("rSeal");
    if (!(await t.until(t.logHas("rlog", "both files into one folder"), what))) console.log(`     log: ${await t.text("rlog")}`);
    return { id: await lastId(), hash: await commitment() };
  };
  const open = async () => { await t.click("oOpen"); await t.until(`document.getElementById("overdict").textContent.length > 0`, "open verdict"); return t.text("overdict"); };
  const record = (name, fields) => { const p = path.join(tmp, name); fs.writeFileSync(p, JSON.stringify({ purpose: t.PURPOSE, version: 2, office, recipients: [{ role: "office", address: office }], hash: null, writer: null, commitTx: null, ...fields })); return p; };
  const typo = (a) => a.slice(0, -1) + (a.endsWith("q") ? "p" : "q"); // one changed character: the bech32 checksum fails
  const focused = () => t.js(`document.activeElement?.id ?? ""`);
  const lastLog = (s) => `document.querySelector("#olog li:last-child")?.textContent.startsWith(${JSON.stringify(s)})`;

  await t.cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 800, deviceScaleFactor: 1, mobile: true });
  try {
    // ---- seal side, with the stub QoreX wallet the core test installed ----
    await t.go("/use");
    if (await t.until(`document.getElementById("rCommit").textContent === "Commit with QoreX (experimental)"`, "QoreX detected"))
      t.check(await t.js(`document.getElementById("rQxHint").hidden && document.getElementById("rCommit").disabled`), "use 2.0: QoreX found: button says experimental, no hint, disabled until a seal");

    // Readiness: the test office (card on the site), the reader (card from a file) and an address with no keys.
    const unknown = t.account().address;
    await t.setFile("rCards", t.readerCardPath);
    await set("rOffice", office);
    await set("rAlso", `${reader.address}, ${unknown}`);
    const line = (a) => `[...document.querySelectorAll("#rReady li")].find((li) => li.textContent.includes(${JSON.stringify(a.slice(-6))}))`;
    if (await t.until(`document.querySelectorAll("#rReady li").length === 3 && ${line(unknown)}?.textContent.includes("not registered")`, "readiness lines")) {
      const [o, r, u] = await t.js(`[${[office, reader.address, unknown].map((a) => `${line(a)}?.className + " " + ${line(a)}?.textContent`).join(",")}]`);
      t.check(o.startsWith("ok office") && o.includes("ready — ML-DSA-87 key yes · ML-KEM-1024 key yes (block 42)") && o.includes("card from this site, checked against the chain"), "use 2.0: readiness: the office is ready, both keys and its card checked");
      t.check(r.startsWith("ok reader") && r.includes("card from your file, checked against the chain"), "use 2.0: readiness: a reader's card brought as a file is checked");
      t.check(u.startsWith("bad reader") && u.includes("not registered") && u.includes("ML-DSA-87 key no · ML-KEM-1024 key no") && !u.includes("ready —"), "use 2.0: readiness: an unknown address is not registered");
    }
    await set("rOffice", typo(office));
    if (await t.until(`document.querySelector("#rReady li")?.textContent.includes("checksum fails — check for a typo")`, "typo office line"))
      t.check(!(await t.js(`document.querySelector("#rReady li").textContent`)).includes("not registered"), "use 2.0: readiness: a typo in the office address fails the checksum, not 'not registered'");
    await set("rOffice", "");
    if (await t.until(`document.querySelector("#rReady li")?.textContent === "office: required — type its qor1 address."`, "empty office line")) t.check(true, "use 2.0: readiness: an empty office field says it is required");
    await set("rOffice", office);

    // Seal #1 to office + reader, commit through the stub wallet: the status link for the candidate appears.
    await set("rAlso", reader.address);
    await t.js(`document.getElementById("rSeal").focus()`);
    const one = await seal("seal #1");
    t.check(await t.js(t.logHas("rlog", "Sealed hybrid (ML-KEM-1024 + X25519) to 2 readers")) && !!one.hash, "use 2.0: seal #1 to office + reader");
    t.check(await focused() === "rSeal", "use 2.0: keyboard focus stays on Seal after sealing (not dropped to <body>)");
    t.check(await t.js(t.logHas("rlog", "Next: Commit with QoreX, or download both files")), "use 2.0: with QoreX, the Next line offers Commit with QoreX");
    t.check(await t.js(`document.getElementById("rStatus").hidden`), "use 2.0: no status link before a commit");
    await t.js(`document.getElementById("rCommit").focus()`);
    await t.click("rCommit");
    if (await t.until(`!document.getElementById("rStatus").hidden`, "status link")) {
      t.check(await focused() === "rRec", "use 2.0: after a QoreX commit, focus moves to Download record (Commit is disabled)");
      const w = await t.js(`window.qorex.native.getKey().then((k) => k.bech32Address)`);
      const href = await t.js(`document.getElementById("rStatusUrl").href`);
      t.check(href === `https://recoseal.vercel.app/ledger?writer=${w}&office=${office}` && (await t.text("rStatus")).includes("Send this to the candidate: it shows the commit, never the letter."),
        "use 2.0: after a QoreX commit, a status link /ledger?writer=…&office=… for the candidate");
    }
    t.check(await t.js(`document.documentElement.scrollWidth <= 360`), "use 2.0: 360 px wide, no horizontal overflow (readiness, log, status link)");
    await t.click("rEnv");
    const env1 = await wait(`${one.id}.qoreseal`);

    // Seal #2: a letter that is never committed.
    await set("rAlso", "");
    await t.js(`document.getElementById("rLetter").value = "A second letter that nobody commits. Testnet only."`);
    const two = await seal("seal #2");
    await t.click("rEnv");
    await wait(`${two.id}.qoreseal`);

    // The commit of letter #1 by W1, and a later copy of the same hash by W2.
    const W1 = t.account().address, W2 = t.account().address, TX1 = "A1".repeat(32), TX2 = "B2".repeat(32);
    t.addTx(TX1, { sha256: one.hash, writer: W1, office }, "11218500", true, "2026-12-04T01:00:00Z");
    t.addTx(TX2, { sha256: one.hash, writer: W2, office }, "11218600", true, "2026-12-04T02:00:00Z");
    // Let the readiness check for the emptied readers field finish: no API request is in flight when the page goes.
    await t.until(`document.querySelectorAll("#rReady li").length === 1`, "readiness settled");
    await t.pageClean("use 2.0 (wallet)");

    // ---- no wallet: hide the stub (scripts run in the order they were added), open with no record ----
    const { identifier } = await t.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.qorex = undefined;" });
    try {
      // QoreX injected after the page loaded: the second look finds it.
      await t.go("/use");
      await t.js(`window.qorex = { native: { capabilities: ["signAndBroadcast"] } }`);
      if (await t.until(`document.getElementById("rCommit").textContent === "Commit with QoreX (experimental)"`, "late QoreX"))
        t.check(true, "use 2.0: QoreX injected after load is detected by the second look");
      await t.go("/use");
      await t.sleep(1700); // past the late second look
      t.check(await t.js(`document.getElementById("rQxHint").hidden && document.getElementById("rCommit").textContent === "Commit with QoreX"`), "use 2.0: no QoreX: plain label, no hint before a seal");
      await set("rOffice", office);
      await seal("seal without wallet");
      t.check(await t.js(`document.getElementById("rCommit").disabled && !document.getElementById("rEnv").disabled`), "use 2.0: no QoreX: Commit stays disabled after sealing");
      t.check(await t.js(`${t.logHas("rlog", "Next: download both files into one folder")} && !${t.logHas("rlog", "QoreX")}`), "use 2.0: no QoreX: the Next line is only the download + CLI line");
      t.check(await t.js(`!document.getElementById("rQxHint").hidden && document.getElementById("rQxHint").textContent === "QoreX not detected: commit with the CLI line below."`),
        "use 2.0: no QoreX: after a seal, the one-line hint points at the CLI line");
      // A recipient card whose address has a typo: the checksum message, not taken as a card.
      const typoCard = path.join(tmp, "typo-card.json");
      fs.writeFileSync(typoCard, JSON.stringify({ ...JSON.parse(fs.readFileSync(t.readerCardPath, "utf8")), address: typo(reader.address) }));
      await t.setFile("rCards", typoCard);
      if (await t.until(t.logHas("rlog", "Card typo-card.json"), "typo card"))
        t.check(await t.js(t.logHas("rlog", `Card typo-card.json: "${typo(reader.address)}" is not a valid qor1 address (checksum fails — check for a typo).`)),
          "use 2.0: a recipient card with a typo in its address: the checksum message");

      // Envelope + office key, no record, no office typed: found by search, the earliest block wins, the copy is
      // listed. The key's own address was searched, so it is not called "the office".
      await t.setFile("oEnv", path.join(tmp, `${one.id}.qoreseal`));
      await t.setFile("oKey", t.openKeyPath);
      await t.until(t.logHas("olog", "Read in this tab only"), "office key");
      const v1 = await open();
      t.check(v1.startsWith(`MATCH (salted v2) — committed by ${W1} to this key's address ${office}, block 11218500. If you are a reader, type the office's qor1`)
        && v1.endsWith("Check that this is the writer you expect.") && !v1.includes(W2) && !v1.includes("you, the office"),
        "use 2.0: envelope + key, no record: MATCH from the search, earliest block wins, the key's address is not called the office");
      t.check(await t.js(`[...document.querySelectorAll("#olog li.bad")].some((li) => li.textContent.includes("also in 1 later tx") && li.textContent.includes(${JSON.stringify(W2)}))`),
        "use 2.0: a later copy of the same hash is warned about, with its sender");
      // The same with the office typed: now it is "you, the office".
      await t.js(`document.getElementById("oOffice").value = ${JSON.stringify(office)}`);
      const v1b = await open();
      t.check(v1b.startsWith(`MATCH (salted v2) — committed by ${W1} to you, the office, block 11218500.`) && v1b.endsWith("Check that this is the writer you expect."),
        "use 2.0: envelope + office key + office typed: MATCH to you, the office");
      if (await t.until(`!document.getElementById("oSave").hidden`, "save button")) {
        const salt = /not on chain\): ([0-9a-f]{64})/.exec(await t.text("olog"))?.[1];
        await t.click("oSave");
        const copy = await wait(`${one.id}-verified.txt`);
        t.check(copy.startsWith("To the Admissions Office: I recommend A. Student") && copy.includes(`Commit tx:    ${TX1}`) && copy.includes(`Commitment:   ${one.hash}`)
          && copy.includes(`Committed by: ${W1}`) && copy.includes(`To office:    ${office}`) && copy.includes("Block:        11218500") && copy.includes("2026-12-04T01:00:00Z")
          && copy.includes(`https://recoseal.vercel.app/ledger?writer=${W1}&office=${office}`) && copy.includes("salt is left out"),
        "use 2.0: Save verified copy: letter, tx, block, time, committer, office and status link");
        t.check(!!salt && !copy.includes(salt), "use 2.0: the verified copy does not contain the salt");
      }

      // The reader's key. Without the office: told to type it. A stranger's copy of the hash sent to the reader's
      // own address is not passed off as the office's commit. With the office typed: MATCH as a reader.
      await t.js(`document.getElementById("oOffice").value = ""`);
      await t.setFile("oKey", t.readerKeyPath);
      await t.until(t.logHas("olog", `for ${reader.address.slice(0, 10)}`), "reader key");
      t.check(await t.js(`document.getElementById("oSave").hidden && document.getElementById("overdict").textContent === ""`), "use 2.0: a new key clears the last verdict and its Save button");
      const v2 = await open();
      t.check(v2.includes("NOT COMMITTED YET") && v2.includes("If you are a reader, type the office") && !v2.includes("MATCH"), "use 2.0: a reader without the office typed is told to type it");
      const W3 = t.account().address;
      t.addTx("C3".repeat(32), { sha256: one.hash, writer: W3, office: reader.address }, "11218700", true, "2026-12-04T03:00:00Z");
      const v2b = await open();
      t.check(v2b.startsWith(`MATCH (salted v2) — committed by ${W3} to this key's address ${reader.address}, block 11218700. If you are a reader, type the office's qor1`) && !v2b.includes("you, the office"),
        "use 2.0: a copy sent to the reader's own address is shown as that, with a prompt to type the office");
      await t.js(`document.getElementById("oOffice").value = ${JSON.stringify(office)}`);
      const v3 = await open();
      t.check(v3.startsWith(`MATCH (salted v2) — committed by ${W1} to office ${office}, block 11218500.`) && v3.includes("you opened it as a reader"), "use 2.0: a reader key with the office typed in: MATCH as a reader");

      // A letter never committed: plain not-committed verdict, no MATCH, no save button.
      await t.js(`document.getElementById("oOffice").value = ""`);
      await t.setFile("oEnv", path.join(tmp, `${two.id}.qoreseal`));
      await t.setFile("oKey", t.openKeyPath);
      await t.until(`document.getElementById("olog").textContent.split("office-open-key.json").length > 2`, "office key again");
      const v4 = await open();
      t.check(v4.startsWith(`NOT COMMITTED YET — no hybrid-signed commit of this letter to ${office}.`) && !v4.includes("MATCH") && (await t.js(`document.getElementById("oSave").hidden`)),
        "use 2.0: nothing committed: not-committed verdict, no MATCH, no save");

      // Load the recorded letter: the salted v2 three-reader one. Then your own envelope (office key still loaded):
      // the recorded record is set aside, not used against it.
      await t.click("oLoad");
      if (await t.until(t.logHas("olog", "Envelope from the recorded run"), "load recorded")) {
        const { office: bob, tx } = t.proof.commitV2;
        t.check(await t.js(t.logHas("olog", `Record from the recorded run: office ${bob.slice(0, 10)}…${bob.slice(-6)}, commit ${tx.slice(0, 12)}…`)),
          "use 2.0: Load the recorded letter loads the salted v2 three-reader record");
      }
      await t.setFile("oEnv", path.join(tmp, `${one.id}.qoreseal`));
      await t.until(t.logHas("olog", "is set aside"), "recorded record set aside");
      const v5 = await open();
      t.check(v5.startsWith(`MATCH (salted v2) — committed by ${W1} to this key's address ${office}, block 11218500.`), "use 2.0: after Load recorded, your own envelope + key: MATCH (the recorded record is not used)");

      // Open as a stranger uses a one-off key: the office key file stays loaded for the next open.
      await t.click("oStranger");
      if (await t.until(t.logHas("overdict", "CANNOT OPEN"), "stranger"))
        t.check((await open()).startsWith("MATCH (salted v2)"), "use 2.0: Open as a stranger keeps the chosen key file for the next open");

      // A typo in the office field fails the checksum: no search of the wrong address.
      await t.js(`document.getElementById("oOffice").value = ${JSON.stringify(typo(office))}`);
      await t.click("oOpen");
      if (await t.until(t.logHas("olog", "checksum fails — check for a typo"), "office typo"))
        t.check(await t.text("overdict") === "", "use 2.0: a typo in the office qor1 says the checksum fails, no verdict");
      // Typos read from files: a record's office and a key file's address get the same checksum message.
      await t.setFile("oRec", record("rec-typo.json", { office: typo(office) }));
      if (await t.until(t.logHas("olog", "rec-typo.json is not a Sealette record"), "record typo"))
        t.check(await t.js(t.logHas("olog", `rec-typo.json is not a Sealette record: "${typo(office)}" is not a valid qor1 address (checksum fails — check for a typo).`)),
          "use 2.0: a record with a typo in its office: the checksum message");
      const typoKey = path.join(tmp, "key-typo.json");
      fs.writeFileSync(typoKey, JSON.stringify({ ...JSON.parse(fs.readFileSync(t.openKeyPath, "utf8")), address: typo(office) }));
      await t.setFile("oKey", typoKey);
      if (await t.until(lastLog("Open key key-typo.json"), "key typo"))
        t.check(await t.js(t.logHas("olog", `key-typo.json: "${typo(office)}" is not a valid qor1 address (checksum fails — check for a typo).`)),
          "use 2.0: a key file with a typo in its address: the checksum message");
      await t.setFile("oKey", t.openKeyPath);
      await t.until(lastLog("Open key office-open-key.json"), "office key back");

      // A record without commitTx: the commit is found by searching the record's office.
      await t.js(`document.getElementById("oOffice").value = ""`);
      await t.setFile("oRec", record("rec-nocommit.json", { envelope: `${one.id}.qoreseal`, hash: one.hash }));
      await t.until(t.logHas("olog", "Record rec-nocommit.json"), "record without commitTx");
      const r1 = await open();
      t.check(r1.startsWith(`MATCH (salted v2) — committed by ${W1} to you, the office, block 11218500.`), "use 2.0: a record without commitTx: the commit is found by search (MATCH)");
      // An office typed that the record contradicts: refused, nothing searched.
      await t.js(`document.getElementById("oOffice").value = ${JSON.stringify(reader.address)}`);
      const r2 = await open();
      t.check(r2 === `REFUSED — the record names office ${office}, you asked for ${reader.address}.`, "use 2.0: a typed office the record contradicts is REFUSED");
      await t.js(`document.getElementById("oOffice").value = ""`);

      // A record naming a later copy. Sent by someone else: REFUSED. Sent by the record's writer: the earliest tx counts.
      await t.setFile("oRec", record("rec-copy-w2.json", { envelope: `${one.id}.qoreseal`, hash: one.hash, writer: W2, commitTx: TX2 }));
      await t.until(t.logHas("olog", "Record rec-copy-w2.json"), "record naming a copy");
      const r3 = await open();
      t.check(r3.startsWith(`REFUSED — the earliest commit of this letter was sent by ${W1}, not by the record's writer`) && await t.js(`document.getElementById("oSave").hidden`),
        "use 2.0: a record naming a later copy by another sender is REFUSED");
      const TX4 = "D4".repeat(32);
      t.addTx(TX4, { sha256: one.hash, writer: W1, office }, "11218650", true, "2026-12-04T02:30:00Z");
      await t.setFile("oRec", record("rec-copy-w1.json", { envelope: `${one.id}.qoreseal`, hash: one.hash, writer: W1, commitTx: TX4 }));
      await t.until(t.logHas("olog", "Record rec-copy-w1.json"), "record naming a copy by the writer");
      const r4 = await open();
      t.check(r4.startsWith(`MATCH (salted v2) — committed by ${W1} to you, the office, block 11218500.`) && await t.js(t.logHas("olog", `the earliest commit, tx ${TX1.slice(0, 16)}`)),
        "use 2.0: a record naming a later copy by the same writer: MATCH citing the earliest tx");

      // The record's tx reads, but the office search fails: the record's verdict stands, amber, says the copy check
      // could not run, and offers no Save.
      const down = (u) => (u.pathname === "/cosmos/tx/v1beta1/txs" ? [500, { code: 13, message: "search is down" }] : null);
      await t.setFile("oRec", record("rec-tx1-nosearch.json", { envelope: `${one.id}.qoreseal`, hash: one.hash, writer: W1, commitTx: TX1 }));
      await t.until(t.logHas("olog", "Record rec-tx1-nosearch.json"), "record, search down");
      t.routes.push(down);
      let u1;
      try { u1 = await open(); } finally { t.routes.splice(t.routes.indexOf(down), 1); }
      t.check(u1 === `MATCH (salted v2) — committed by ${W1} to you, the office, block 11218500. The copy check could not run, so an earlier commit of this letter was not looked for. Check that this is the writer you expect.`
        && await t.js(`document.getElementById("overdict").className === "verdict warn" && document.getElementById("oSave").hidden`),
        "use 2.0: record + office search down: amber MATCH that says the copy check could not run, no Save");

      // Pruned history (the nodes serve blocks from 11218550 up): the commit at 11218500 is not seen.
      t.pruned.below = 11218550;
      await t.setFile("oRec", record("rec-tx1.json", { envelope: `${one.id}.qoreseal`, hash: one.hash, writer: W1, commitTx: TX1 }));
      await t.until(t.logHas("olog", "Record rec-tx1.json"), "record naming the commit");
      const p1 = await open();
      t.check(p1.startsWith(`MATCH (salted v2), earliest among the transactions read — committed by ${W1} to you, the office, block 11218500; blocks below 11218550 are not served, so an earlier commit could exist.`)
        && await t.js(`document.getElementById("overdict").className === "verdict warn" && document.getElementById("oSave").hidden`),
        "use 2.0: record + pruned history: no plain MATCH, no Save verified copy");
      // A record naming W1's later copy TX4, while W1's commit TX1 is below the served blocks: W2's copy TX2 is the
      // earliest read. Still REFUSED, but said as partial: the real earliest commit could be the writer's.
      await t.setFile("oRec", record("rec-tx4-pruned.json", { envelope: `${one.id}.qoreseal`, hash: one.hash, writer: W1, commitTx: TX4 }));
      await t.until(t.logHas("olog", "Record rec-tx4-pruned.json"), "record naming a copy, pruned");
      const p1b = await open();
      t.check(p1b === `REFUSED — among the transactions read, the earliest commit of this letter was sent by ${W2}, not by the record's writer (tx ${TX2}, block 11218600); blocks below 11218550 are not served, so an earlier commit could exist.`
        && await t.js(`document.getElementById("oSave").hidden`), "use 2.0: record naming a copy + pruned history: REFUSED said as partial, no Save");
      await set("oRec", "");
      await t.js(`document.getElementById("oOffice").value = ${JSON.stringify(office)}`);
      const p2 = await open();
      t.check(p2.startsWith(`MATCH (salted v2), earliest among the transactions read — committed by ${W2} to you, the office, block 11218600; blocks below 11218550 are not served, so an earlier commit could exist.`)
        && await t.js(`document.getElementById("oSave").hidden`), "use 2.0: search + pruned history: the copy is not passed off as the commit, no Save");
      t.pruned.below = 11218800;
      const p3 = await open();
      t.check(p3.startsWith(`NOT FOUND — no commit of this letter to ${office} in blocks from 11218800 up; blocks below 11218800 are not served`) && !p3.includes("NOT COMMITTED"),
        "use 2.0: nothing in the blocks served: NOT FOUND in blocks from N up, never 'not committed'");
      t.pruned.below = null;

      // A commit and a copy in the same block (commit first): the first one counts.
      const TX5 = "E5".repeat(32), TX6 = "F6".repeat(32);
      t.addTx(TX5, { sha256: two.hash, writer: W1, office }, "11218750", true, "2026-12-04T03:30:00Z");
      t.addTx(TX6, { sha256: two.hash, writer: W2, office }, "11218750", true, "2026-12-04T03:30:00Z");
      await t.setFile("oEnv", path.join(tmp, `${two.id}.qoreseal`));
      await t.until(lastLog(`Envelope ${two.id}.qoreseal`), "letter two");
      const s1 = await open();
      t.check(s1.startsWith(`MATCH (salted v2) — committed by ${W1} to you, the office, block 11218750.`), "use 2.0: commit and copy in one block: the earlier position in the block counts");

      // More than 500 transfers: 300 newer ones are still read in full (10 pages, as the CLI); past 500 it is partial.
      const fill = (from, n) => Array.from({ length: n }, (_, i) => {
        const h = `F${(from + i).toString(16).toUpperCase().padStart(63, "0")}`;
        t.addTx(h, { writer: W3, office, memo: "not a commit" }, String(11219000 + from + i));
        return h;
      });
      const fillers = fill(0, 300);
      await t.setFile("oEnv", path.join(tmp, `${one.id}.qoreseal`));
      await t.until(lastLog(`Envelope ${one.id}.qoreseal`), "letter one again");
      const m1 = await open();
      t.check(m1.startsWith(`MATCH (salted v2) — committed by ${W1} to you, the office, block 11218500.`) && await t.js(`!document.getElementById("oSave").hidden`),
        "use 2.0: 300 newer transfers: the 10-page read still finds the commit, full MATCH with Save");
      fillers.push(...fill(300, 201));
      const m2 = await open();
      t.check(m2.startsWith(`NOT FOUND — no commit of this letter to ${office} among the newest 500 transfers; older transfers were not read`) && await t.js(`document.getElementById("oSave").hidden`),
        "use 2.0: more than 500 newer transfers: NOT FOUND among the newest 500, never 'not committed'");
      for (const h of fillers) delete t.txs[h];

      // An open still searching when an input changes: its result is dropped. Otherwise it would set a verdict for
      // the old inputs, and Save would write the old letter under the new envelope's name. The page's tx searches
      // are held until released; __done counts parsed answers (the rest of a run after that is synchronous).
      await t.js(`(() => {
        const f0 = window.__f0 = window.fetch;
        window.__hold = () => { window.__waiting = window.__done = 0; window.__gate = new Promise((ok) => { window.__release = ok; }); };
        window.fetch = async (u, init) => {
          if (!window.__gate || !String(u).includes("/cosmos/tx/v1beta1/txs?")) return f0(u, init);
          window.__waiting++; await window.__gate;
          const r = await f0(u, init), json = r.json.bind(r);
          r.json = () => json().finally(() => { window.__done++; });
          return r;
        };
      })()`);
      try {
        for (const [what, change, changed] of [
          ["the envelope", () => t.setFile("oEnv", path.join(tmp, `${two.id}.qoreseal`)), lastLog(`Envelope ${two.id}.qoreseal`)],
          ["the office", () => t.js(`(e => { e.value = ""; e.dispatchEvent(new Event("input")); })(document.getElementById("oOffice"))`), `document.getElementById("oOffice").value === ""`],
        ]) {
          await t.js("window.__hold()");
          await t.click("oOpen");
          if (!(await t.until("window.__waiting === 1", `search held (${what})`))) continue;
          await change();
          await t.until(changed, `${what} changed`);
          await t.js("window.__release()");
          if (await t.until("window.__done === 1", `held search done (${what})`))
            t.check(await t.js(`document.getElementById("overdict").textContent === "" && document.getElementById("oSave").hidden`),
              `use 2.0: ${what} changed while the search runs: the old open sets no verdict and no Save`);
        }
      } finally {
        await t.js("window.__release?.(); window.fetch = window.__f0");
      }
      t.check(await t.js(`document.documentElement.scrollWidth <= 360`), "use 2.0: 360 px wide, no horizontal overflow (open side)");
      await t.pageClean("use 2.0 (no wallet)");
    } finally {
      await t.cdp("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    }
  } finally {
    await t.cdp("Emulation.clearDeviceMetricsOverride");
  }
};
