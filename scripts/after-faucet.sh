#!/usr/bin/env bash
# One shot after alice is funded: live testnet run -> PROOF.md + site data -> public re-check -> video.
set -euo pipefail
cd "$(dirname "$0")/.."
scripts/demo.sh
node scripts/build-proof.mjs
(cd apps/seal && node verify-public.mjs samples/letter.txt && ! node verify-public.mjs samples/swapped.txt >/dev/null && echo "swapped letter: REFUSED as expected")
docs/media/make-video.sh
git add -A && git status --short
echo "Next: review the logs in evidence/, watch docs/media/recoseal-demo-1080p.mp4, then commit, push and deploy (vercel apps/web --prod)."
