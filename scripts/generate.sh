#!/usr/bin/env bash
# Usage: scripts/generate.sh "<teacher request>" <outdir>
# Example: scripts/generate.sh "grade 7 lab on cell membranes" out/cell-lab
#
# Turns a short request into an MCPS middle school science assignment:
#   1. works out grade, unit, NGSS code and type from the request and data/curriculum.json
#   2. asks the AI for the assignment as JSON fields only
#   3. runs the validator (caps) and the word-list flagger (data/ai-tells.json)
#   4. runs the AI prose critic (.claude/agents/ai-prose-checker.md)
#   5. sends only the flagged fields and findings back for a rewrite, then back to 3
# At most 3 rounds. Clean: writes assignment.json, assignment.html, assignment.docx,
# answer-key.html, answer-key.docx to <outdir> and exits 0. Still flagged after round 3:
# writes nothing, prints "failed: AI prose remained after 3 rounds" and the list, exits 1.
#
# AI: `claude -p` on your Claude subscription (see scripts/lib/ai.mjs for the Gemini seam).
# Tests replace the AI with MCPS_GENERATE_CMD and MCPS_CRITIC_CMD.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ "$#" -ne 2 ]; then
  echo 'usage: scripts/generate.sh "<request>" <outdir>' >&2
  exit 2
fi
exec node "$here/generate.mjs" "$1" "$2"
