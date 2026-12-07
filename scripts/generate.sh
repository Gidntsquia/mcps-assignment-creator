#!/usr/bin/env bash
# Usage: scripts/generate.sh "<request>" <outdir>
# Example: scripts/generate.sh "grade 7 lab on cell membranes" out/cell-lab
#
# Writes <outdir>/assignment.json, assignment.html, assignment.docx, answer-key.html, answer-key.docx
# and prints one line naming them. If AI prose is still flagged after 3 rounds it writes nothing,
# prints "failed: AI prose remained after 3 rounds" and the fields still flagged, and exits 1.
#
# AI calls use `claude -p` on your Claude subscription (see scripts/lib/ai.mjs).
# For tests, MCPS_GENERATE_CMD and MCPS_CRITIC_CMD replace the AI.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec node "$here/generate.mjs" "$@"
