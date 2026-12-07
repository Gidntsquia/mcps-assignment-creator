#!/usr/bin/env bash
# Usage: scripts/generate.sh "<teacher request>" <outdir>
# Example: scripts/generate.sh "grade 7 lab on cell membranes" out/cell-lab
#
# Writes <outdir>/assignment.json, assignment.html, assignment.docx, answer-key.html and
# answer-key.docx, or prints "failed: ..." and writes nothing.
#
# The AI is the `claude` command (your Claude subscription) unless these are set:
#   MCPS_GENERATE_CMD  replaces every writing call (prompt on stdin, assignment JSON on stdout)
#   MCPS_CRITIC_CMD    replaces the AI prose checker (prints a JSON array, [] means clean)
#   MCPS_AI            adapter name: claude (default) or gemini (not built yet)
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ "$#" -ne 2 ]; then
  echo 'usage: scripts/generate.sh "<request>" <outdir>' >&2
  exit 2
fi
exec node "$here/generate.mjs" "$1" "$2"
