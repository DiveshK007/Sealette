// T5: every page says the same thing about what Sealette is and where it lives, and /use explains the flow in five steps.
import fs from "node:fs";

const WEB = new URL("../../web/", import.meta.url);

export default async (t) => {
  const pages = fs.readdirSync(WEB).filter((f) => f.endsWith(".html")).map((f) => (f === "index.html" ? "/" : f === "404.html" ? "/nope" : `/${f.slice(0, -5)}`));
  for (const p of pages) {
    await t.go(p);
    const foot = await t.js(`JSON.stringify({ text: document.querySelector(".site-foot")?.textContent ?? "", links: [...document.querySelectorAll(".site-foot a")].map((a) => a.href) })`);
    const { text, links } = JSON.parse(foot);
    t.check(text.includes("Testnet qorechain-diana only") && text.includes("Test QOR has no value") && text.includes("formerly RecoSeal")
      && links.includes("https://recoseal.vercel.app/") && links.includes("https://build.qorechain.io/p/sealette") && links.includes("https://github.com/DiveshK007/Sealette"),
      `identity ${p}: footer says testnet only, formerly RecoSeal, and links the live site, the fest entry and the repo`);
  }
  // No superlatives or money claims anywhere a visitor reads.
  const banned = /\b(world'?s first|first[- ]ever|the first (app|platform|product|solution|tool)|the only (app|platform|product|solution|tool|way)|guarantee[ds]?|best-in-class|unbreakable|bank-grade|military-grade|profit|yield|mainnet value)\b/i;
  for (const f of fs.readdirSync(WEB).filter((x) => x.endsWith(".html"))) {
    const text = fs.readFileSync(new URL(f, WEB), "utf8").replace(/<script.*?<\/script>/gs, "").replace(/<[^>]+>/g, " ");
    t.check(!banned.test(text), `identity ${f}: no marketing or money claims${banned.test(text) ? ` (found "${text.match(banned)[0]}")` : ""}`);
  }
  // /use: the five-step explainer, in order, above the tools.
  await t.go("/use");
  const steps = JSON.parse(await t.js(`JSON.stringify([...document.querySelectorAll(".explain li strong")].map((s) => s.textContent))`));
  t.check(steps.length === 5 && /key is on chain/.test(steps[0]) && /seal on your machine/.test(steps[1]) && /blinded hash/.test(steps[2])
    && /Only the office/.test(steps[3]) && /REFUSED/.test(steps[4]), `identity /use: five-step explainer in order (${steps.join(" | ")})`);
  t.check(await t.js(`document.querySelector(".explain").compareDocumentPosition(document.getElementById("seal-real")) & Node.DOCUMENT_POSITION_FOLLOWING`) > 0,
    "identity /use: the explainer comes before the tools");
  await t.pageClean("identity /use");
};
