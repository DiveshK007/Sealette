// /use 2.0: office readiness, QoreX detection and the status link on the seal side; opening with only the envelope
// and a key (commit found by search, earliest block wins; "you, the office" only when the office is named), a copy
// sent to a reader's own address, a reader with the office typed in, a letter never committed, the verified copy
// (letter + tx, never the salt), and the recorded v2 letter not leaking its record into the next open. 360 px wide.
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
    if (!(await t.until(t.logHas("rlog", "Next: Commit with QoreX"), what))) console.log(`     log: ${await t.text("rlog")}`);
    return { id: await lastId(), hash: await commitment() };
  };
  const open = async () => { await t.click("oOpen"); await t.until(`document.getElementById("overdict").textContent.length > 0`, "open verdict"); return t.text("overdict"); };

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
    await set("rOffice", "");
    if (await t.until(`document.querySelector("#rReady li")?.textContent === "office: required — type its qor1 address."`, "empty office line")) t.check(true, "use 2.0: readiness: an empty office field says it is required");
    await set("rOffice", office);

    // Seal #1 to office + reader, commit through the stub wallet: the status link for the candidate appears.
    await set("rAlso", reader.address);
    const one = await seal("seal #1");
    t.check(await t.js(t.logHas("rlog", "Sealed hybrid (ML-KEM-1024 + X25519) to 2 readers")) && !!one.hash, "use 2.0: seal #1 to office + reader");
    t.check(await t.js(`document.getElementById("rStatus").hidden`), "use 2.0: no status link before a commit");
    await t.click("rCommit");
    if (await t.until(`!document.getElementById("rStatus").hidden`, "status link")) {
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
    await t.pageClean("use 2.0 (wallet)");

    // ---- no wallet: hide the stub (scripts run in the order they were added), open with no record ----
    const { identifier } = await t.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.qorex = undefined;" });
    try {
      await t.go("/use");
      await t.sleep(1700); // past the late second look
      t.check(await t.js(`document.getElementById("rQxHint").hidden && document.getElementById("rCommit").textContent === "Commit with QoreX"`), "use 2.0: no QoreX: plain label, no hint before a seal");
      await set("rOffice", office);
      await seal("seal without wallet");
      t.check(await t.js(`document.getElementById("rCommit").disabled && !document.getElementById("rEnv").disabled`), "use 2.0: no QoreX: Commit stays disabled after sealing");
      t.check(await t.js(`!document.getElementById("rQxHint").hidden && document.getElementById("rQxHint").textContent === "QoreX not detected: commit with the CLI line below."`),
        "use 2.0: no QoreX: after a seal, the one-line hint points at the CLI line");

      // Envelope + office key, no record, no office typed: found by search, the earliest block wins, the copy is
      // listed. The key's own address was searched, so it is not called "the office".
      await t.setFile("oEnv", path.join(tmp, `${one.id}.qoreseal`));
      await t.setFile("oKey", t.openKeyPath);
      await t.until(t.logHas("olog", "Read in this tab only"), "office key");
      const v1 = await open();
      t.check(v1.startsWith(`MATCH (salted v2) — committed by ${W1} to this key's address ${office}, block 11218500. If you are a reader, type the office's qor1`)
        && v1.endsWith("Check the writer is the person you expect.") && !v1.includes(W2) && !v1.includes("you, the office"),
        "use 2.0: envelope + key, no record: MATCH from the search, earliest block wins, the key's address is not called the office");
      t.check(await t.js(`[...document.querySelectorAll("#olog li.bad")].some((li) => li.textContent.includes("also in 1 later tx") && li.textContent.includes(${JSON.stringify(W2)}))`),
        "use 2.0: a later copy of the same hash is warned about, with its sender");
      // The same with the office typed: now it is "you, the office".
      await t.js(`document.getElementById("oOffice").value = ${JSON.stringify(office)}`);
      const v1b = await open();
      t.check(v1b.startsWith(`MATCH (salted v2) — committed by ${W1} to you, the office, block 11218500.`) && v1b.endsWith("Check the writer is the person you expect."),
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
      t.check(await t.js(`document.documentElement.scrollWidth <= 360`), "use 2.0: 360 px wide, no horizontal overflow (open side)");
      await t.pageClean("use 2.0 (no wallet)");
    } finally {
      await t.cdp("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    }
  } finally {
    await t.cdp("Emulation.clearDeviceMetricsOverride");
  }
};
