#!/usr/bin/env bash
# Full testnet run: official Workshop 3 path (M1), then RecoSeal (M2). Output saved to evidence/ (no secrets are printed).
# Needs: alice funded from the faucet. Usage: scripts/demo.sh [m1|m2|m3|all]  (all = m1 + m2, the recorded run)
set -uo pipefail
cd "$(dirname "$0")/../apps/seal"
EV=../../evidence
run() { echo "\$ node $*"; node "$@" 2>&1; echo; }
log() { mkdir -p "$(dirname "$EV/$1")"; tee >(sed -E 's/\x1b\[[0-9;]*m//g' > "$EV/$1"); }
m1() {
  { run seal.mjs whoami
    run seal.mjs register alice
    run seal.mjs fund alice bob 3
    run seal.mjs fund alice eve 3
    run seal.mjs register bob
    run seal.mjs lookup alice
    run seal.mjs send alice "A short recommendation letter for the demo."
    run seal.mjs open alice
    run seal.mjs open eve
    run seal.mjs tamper alice
    run seal.mjs send alice,bob "Board memo: Q4 budget"
    run seal.mjs open bob
    run seal.mjs open alice
    run seal.mjs rotate alice
    run seal.mjs open alice "inbox/$(ls inbox | head -1)"
    run seal.mjs inspect
    run seal.mjs whoami
  } | log m1-workshop/run.txt
}
m2() {
  { run recoseal.mjs seal alice bob samples/letter.txt
    run recoseal.mjs open bob
    run recoseal.mjs open eve
    run seal.mjs open bob "letters/$(ls letters | grep qoreseal | tail -1)"
    run recoseal.mjs swap alice bob samples/swapped.txt
    run recoseal.mjs open bob
  } | log m2-recoseal/run.txt
}
# Salted v2 with three readers: the office, the candidate and an institution recovery key (each a testnet account).
m3() {
  { run seal.mjs init candidate
    run seal.mjs init recovery
    run seal.mjs fund alice candidate 1
    run seal.mjs fund alice recovery 1
    run seal.mjs register candidate
    run seal.mjs register recovery
    run recoseal.mjs seal alice bob samples/letter.txt --also candidate --recovery recovery
    run recoseal.mjs open bob
    run recoseal.mjs open candidate
    run recoseal.mjs open recovery
    run recoseal.mjs open eve
    run recoseal.mjs swap alice bob samples/swapped.txt --also candidate --recovery recovery
    run recoseal.mjs open bob
    run seal.mjs whoami
  } | log m3-salted/run.txt
}
case "${1:-all}" in m1) m1;; m2) m2;; m3) m3;; *) m1; m2;; esac
