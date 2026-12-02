// CI: required QoreChain kit packages must be in a dependency file. Mimics the fest kit check; not the official checker.
import fs from "node:fs";
const deps = JSON.parse(fs.readFileSync(new URL("../apps/seal/package.json", import.meta.url))).dependencies ?? {};
const missing = ["@qorechain/qoreseal", "@qorechain/qoresign"].filter((k) => !deps[k]);
if (missing.length) { console.error(`missing kits: ${missing.join(", ")}`); process.exit(1); }
console.log("kits present:", ["@qorechain/qoreseal", "@qorechain/qoresign"].map((k) => `${k}@${deps[k]}`).join(", "));
