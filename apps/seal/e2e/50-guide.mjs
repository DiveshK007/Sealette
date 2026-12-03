// /guide: loads under the production CSP, the four role sections exist, the CSS-only switcher (in-page links +
// :target) shows one role on click and on keyboard, guide.js marks that link aria-current, every internal link resolves to a file in apps/web, 360 px fits.
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const WEB = fileURLToPath(new URL("../../web/", import.meta.url));
const ROLES = ["office", "writer", "candidate", "verifier"];
// Pages other agents are adding at the same time: skip (with a log line) if the file is not there yet.
const PENDING = new Set(["ledger.html", "security.html"]);

export default async (t) => {
  const shown = () => t.js(`${JSON.stringify(ROLES)}.filter((id) => { const e = document.getElementById(id); return e && getComputedStyle(e).display !== "none"; })`);
  const current = () => t.js(`[...document.querySelectorAll(".role-nav [aria-current=true]")].map((a) => a.id).join()`);
  const key = async (k, code, vk) => {
    for (const type of ["keyDown", "keyUp"]) await t.cdp("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: vk, ...(type === "keyDown" && k === "Enter" ? { text: "\r" } : {}) });
  };

  await t.go("/guide");
  t.check(await t.js(`document.querySelector("h1")?.textContent.trim() === "Get started" && !!document.querySelector('link[href="/guide.css"]')`), "guide: page and its CSS load");
  t.check((await shown()).join() === ROLES.join(), "guide: all four role sections show with no target (works without JS)");
  t.check(await t.js(`${JSON.stringify(ROLES)}.every((id) => document.querySelectorAll("#" + id + " ol.jsteps > li").length >= 3)`), "guide: each role has a numbered checklist");
  t.check(await t.js(`document.querySelectorAll(".faq-list h3").length`) >= 5, "guide: FAQ has at least five questions");
  if (await t.until(`!!document.querySelector(".role-nav [aria-current]")`, "guide: guide.js marks a role link")) t.check(await current() === "go-all", "guide: with no target, All roles is aria-current");

  // Click: one role at a time.
  await t.click("go-writer");
  if (await t.until(`location.hash === "#writer"`, "guide: writer link")) t.check((await shown()).join() === "writer", "guide: click Writer shows only the writer section");
  if (await t.until(`document.getElementById("go-writer").getAttribute("aria-current") === "true"`, "guide: Writer link aria-current")) t.check(await current() === "go-writer", "guide: only the Writer link is aria-current");
  await t.click("go-verifier");
  if (await t.until(`location.hash === "#verifier"`, "guide: verifier link")) t.check((await shown()).join() === "verifier", "guide: click Verifier shows only the verifier section");
  await t.click("go-all");
  if (await t.until(`location.hash === "#roles"`, "guide: all link")) t.check((await shown()).join() === ROLES.join(), "guide: All roles shows every section again");

  // Keyboard: focus Office, Tab to the next role link, Enter.
  await t.js(`document.getElementById("go-office").focus()`);
  await key("Tab", "Tab", 9);
  t.check(await t.js(`document.activeElement?.id`) === "go-writer", "guide: Tab moves between role links");
  await t.js(`document.getElementById("go-candidate").focus()`);
  await key("Enter", "Enter", 13);
  if (await t.until(`location.hash === "#candidate"`, "guide: Enter on Candidate")) t.check((await shown()).join() === "candidate", "guide: Enter on Candidate shows only the candidate section");
  t.check(await t.js(`getComputedStyle(document.getElementById("go-candidate")).backgroundColor === "rgb(17, 20, 24)"`), "guide: the shown role's link is marked");
  if (await t.until(`document.getElementById("go-candidate").getAttribute("aria-current") === "true"`, "guide: Candidate link aria-current")) t.check(await current() === "go-candidate", "guide: only the Candidate link is aria-current (screen readers get the state)");

  // Every same-site link must point at a page in apps/web (and an id on it, if it has a #fragment).
  const links = await t.js(`[...document.querySelectorAll("a[href]")].map((a) => a.href)`);
  let checked = 0;
  for (const href of links) {
    const u = new URL(href);
    if (u.hostname === "explore.qore.network") t.check(u.searchParams.get("network") === "testnet", `guide: explorer link has ?network=testnet (${href})`);
    if (u.origin !== t.BASE) continue;
    const file = u.pathname === "/" ? "index.html" : u.pathname.slice(1) + (u.pathname.includes(".") ? "" : ".html");
    if (!fs.existsSync(WEB + file)) {
      if (PENDING.has(file)) { console.log(`  skip  guide: ${u.pathname} not in apps/web yet (${file})`); continue; }
      t.check(false, `guide: link ${u.pathname} has no apps/web/${file}`);
      continue;
    }
    const id = decodeURIComponent(u.hash.slice(1));
    if (id) t.check(fs.readFileSync(WEB + file, "utf8").includes(`id="${id}"`), `guide: ${u.pathname}${u.hash} points at an element that exists`);
    checked++;
  }
  t.check(checked >= 10, `guide: checked ${checked} internal links`);
  await t.pageClean("/guide");

  // 360 px wide: nothing wider than the screen, with every role showing.
  await t.cdp("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
  try {
    await t.go("/guide");
    const w = await t.js(`[document.documentElement.scrollWidth, document.documentElement.clientWidth]`);
    t.check(w[0] <= w[1] && w[1] <= 360, `guide: no horizontal overflow at 360 px (content ${w[0]} px, viewport ${w[1]} px)`);
  } finally {
    await t.cdp("Emulation.clearDeviceMetricsOverride");
  }
};
