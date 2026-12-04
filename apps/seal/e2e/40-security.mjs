// Security hardening: Trusted Types and extra headers on every page, and the /security page.
import fs from "node:fs";

const WEB = new URL("../../web/", import.meta.url);
// The whole policy, directive by directive: adding 'unsafe-inline' or a third-party host anywhere fails the test.
const CSP = ["default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:",
  "connect-src 'self' https://api-testnet.qore.host https://api-testnet-2.qore.host", "frame-ancestors 'none'", "base-uri 'self'",
  "form-action 'none'", "object-src 'none'", "require-trusted-types-for 'script'", "trusted-types 'none'"];
const directives = (h) => h.split(";").map((d) => d.trim().replace(/\s+/g, " ")).filter(Boolean).sort();
// Pages that read the (stubbed) chain on load, and how each says it is done.
const READY = {
  "/ledger": `document.getElementById("results").getAttribute("aria-busy") === "false"`,
  "/proof": `document.querySelector('#policy [data-k="time"]').textContent !== "…" && document.querySelectorAll(".commit-body .verdict").length === (document.getElementById("v2-card").hidden ? 1 : 2)
    && ![...document.querySelectorAll("#addrs td")].some((td) => td.textContent === "…")`,
};
const SECTIONS = ["encrypted", "on-chain", "commitments", "match", "keys", "browser", "not-covered", "report"];

export default async (t) => {
  // Every page in apps/web (new ones too), plus a 404.
  const pages = [...fs.readdirSync(WEB).filter((f) => f.endsWith(".html") && f !== "404.html").map((f) => (f === "index.html" ? "/" : `/${f.slice(0, -5)}`)), "/nope"];
  t.check(pages.includes("/security"), "security: apps/web/security.html exists");

  // vercel.json: headers[0] covers every path, and no later block (Vercel lets a later match win) touches a security header.
  const vercel = JSON.parse(fs.readFileSync(new URL("../../../vercel.json", import.meta.url), "utf8"));
  t.check(vercel.headers[0].source === "/(.*)", `security: vercel.json headers[0] applies to every path (source ${vercel.headers[0].source})`);
  const SEC = /^(content-security-policy|x-frame-options|cross-origin-.+|origin-agent-cluster|x-dns-prefetch-control)$/i;
  const later = vercel.headers.slice(1).flatMap((b) => b.headers.filter((x) => SEC.test(x.key)).map((x) => `${b.source} ${x.key}`));
  t.check(later.length === 0, `security: no other vercel.json block sets CSP, frame, Cross-Origin-*, Origin-Agent-Cluster or DNS prefetch headers${later.length ? ` (${later.join("; ")})` : ""}`);

  // Headers as served: the harness sends vercel.json headers[0], the same block Vercel sends on every path.
  for (const p of pages) {
    const r = await fetch(t.BASE + p);
    const csp = r.headers.get("content-security-policy") ?? "";
    t.check(JSON.stringify(directives(csp)) === JSON.stringify([...CSP].sort()), `security: ${p} is served with exactly the strict CSP, Trusted Types included`);
    t.check(r.headers.get("cross-origin-resource-policy") === "same-origin" && r.headers.get("origin-agent-cluster") === "?1"
      && r.headers.get("x-dns-prefetch-control") === "off" && r.headers.get("x-frame-options") === "DENY", `security: ${p} has CORP, Origin-Agent-Cluster, DNS prefetch off, frame deny`);
  }

  // Each page loads, and the main local buttons run, with no CSP or Trusted Types violation and no page error.
  await t.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "window.__err=[];addEventListener('error',e=>__err.push(String(e.message)));addEventListener('unhandledrejection',e=>__err.push(String(e.reason)))" });
  for (const p of pages) {
    await t.go(p);
    if (p === "/") {
      await t.click("seal");
      if (await t.until(`!document.getElementById("hashline").hidden`, "security: home seal")) {
        await t.click("openOffice"); await t.click("openEve"); await t.click("tamper");
        if (await t.until(`${t.logHas("trylog", "Office: opened")} && ${t.logHas("trylog", "Eve: CANNOT OPEN")} && ${t.logHas("trylog", "no longer opens")}`, "security: home buttons"))
          t.check(true, "security: home Seal, Open as office, Open as Eve, Flip one bit all ran");
      }
    }
    if (p === "/use") {
      await t.click("oLoad");
      if (await t.until(t.logHas("olog", "from the recorded run"), "security: /use load recorded")) {
        await t.click("oStranger");
        if (await t.until(t.logHas("overdict", "CANNOT OPEN"), "security: /use stranger")) t.check(true, "security: /use Load the recorded letter, Open as a stranger ran");
      }
    }
    if (READY[p]) await t.until(READY[p], `security: ${p} finished its chain reads`);
    await t.pageClean(`security: ${p}`);
    const err = await t.js("window.__err");
    t.check(Array.isArray(err) && err.length === 0, `security: ${p}: no page errors${err?.length ? ` (${err.join("; ")})` : ""}`);
  }

  // /security content: every section with its heading, the links it promises, the real recorded txs.
  await t.go("/security");
  const s = await t.js(`(() => {
    const secs = ${JSON.stringify(SECTIONS)}.map((id) => { const el = document.getElementById(id); const h = el && document.getElementById(el.getAttribute("aria-labelledby")); return !!(h && h.tagName === "H2" && h.textContent.trim() && el.contains(h)); });
    const hrefs = [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href"));
    return { secs, h1: document.querySelectorAll("h1").length, hrefs, styled: document.querySelectorAll("[style]").length, inline: [...document.scripts].filter((x) => !x.src).length,
      current: document.querySelector('.site-head a[aria-current="page"]')?.getAttribute("href") };
  })()`);
  t.check(s.secs.every(Boolean) && s.h1 === 1, `security: page has one h1 and every section (${SECTIONS.join(", ")}) with its own h2`);
  t.check(s.hrefs.includes("https://github.com/DiveshK007/Sealette/blob/main/docs/THREAT.md") && s.hrefs.includes("/proof#policy")
    && s.hrefs.includes("https://github.com/DiveshK007/Sealette/issues"), "security: links to THREAT.md, /proof#policy and GitHub issues");
  const tx = (h) => `https://explore.qore.network/tx/${h}?network=testnet`;
  t.check(s.hrefs.includes(tx(t.proof.commit.tx)) && (!t.proof.commitV2 || s.hrefs.includes(tx(t.proof.commitV2.tx))), "security: v1 and v2 explorer links are the recorded txs, on testnet");
  t.check(s.styled === 0 && s.inline === 0 && s.current === "/security", "security: no style attributes, no inline scripts, nav marks the page");
  // MATCH copy follows the agreed rules: record / no record / partial read / home Verify; earliest commit everywhere; readers testable.
  const c = await t.js(`({ h3: [...document.querySelectorAll("#match h3")].map((x) => x.textContent), m: document.getElementById("match").textContent.replace(/\\s+/g, " "), lede: document.querySelector("#match .sec-lede").textContent.replace(/\\s+/g, " "),
    n: document.getElementById("not-covered").textContent.replace(/\\s+/g, " ") })`);
  t.check(["The earliest commit counts", "With a record that names its commit", "Without a record, or one with no commit", "When the read is partial", "Verify on the home page"].every((x) => c.h3.includes(x))
    && !c.m.includes("only when every check") && c.m.includes("Use it with or without a record, and the CLI's inbox, history and open"), "security: MATCH section states the record, no-record, partial-read and Verify rules, earliest commit on every path");
  t.check(c.n.includes("Envelopes are not anonymous") && c.n.includes("is one of its readers"), "security: not-covered says whoever has the envelope can test a known address as a reader");
  t.check(c.lede.includes("NOT COMMITTED YET when a full read finds no commit") && c.lede.includes("NOT FOUND when the read was partial"), "security: MATCH lede lists both no-commit verdicts (NOT COMMITTED YET after a full read, NOT FOUND after a partial one)");

  // Trusted Types are enforced, not just sent: an HTML sink and a new policy both throw, and a violation is reported.
  const tt = await t.js(`(() => { const o = {};
    try { document.createElement("div").innerHTML = "<b>x</b>"; o.html = "allowed"; } catch (e) { o.html = e.name; }
    try { trustedTypes.createPolicy("probe", { createHTML: (x) => x }); o.policy = "allowed"; } catch (e) { o.policy = e.name; }
    return o; })()`);
  t.check(tt.html === "TypeError" && tt.policy === "TypeError", `security: the browser blocks innerHTML and policy creation (${JSON.stringify(tt)})`);
  if (await t.until(`window.__csp.some((v) => v.startsWith("require-trusted-types-for"))`, "security: Trusted Types violation reported", 3000))
    t.check(true, "security: the blocked sink is reported as a require-trusted-types-for violation");

  // 360 px wide: nothing sticks out sideways.
  await t.cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
  try {
    await t.go("/security");
    const o = await t.js(`(() => { const w = document.documentElement.clientWidth;
      return { w, sw: document.documentElement.scrollWidth, wide: [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > w + 1).slice(0, 3).map((e) => e.tagName + "." + e.className) }; })()`);
    t.check(o.w === 360 && o.sw <= o.w, `security: 360 px wide, no sideways overflow (scrollWidth ${o.sw}${o.wide.length ? `; ${o.wide.join(", ")}` : ""})`);
    await t.pageClean("security: /security at 360 px");
  } finally {
    await t.cdp("Emulation.clearDeviceMetricsOverride");
  }
};
