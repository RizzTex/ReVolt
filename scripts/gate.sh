#!/usr/bin/env bash
# Gate wajib batch Tahap 10D (AGENTS.md).
# Lolos hanya bila npm test sukses dengan fail 0 dan cancelled 0.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
mkdir -p .scratch
LOG=".scratch/gate-npm-test.log"

set +e
npm test 2>&1 | tee "$LOG"
status=${PIPESTATUS[0]}
set -e

if [ "$status" -ne 0 ]; then
  echo "GATE GAGAL: npm test exit $status"
  exit "$status"
fi

# Ringkasan node:test memakai karakter ℹ. Pastikan nol, bukan sekadar exit 0.
grep -Eq '^ℹ fail 0[[:space:]]*$' "$LOG" || {
  echo "GATE GAGAL: fail bukan 0"
  exit 1
}
grep -Eq '^ℹ cancelled 0[[:space:]]*$' "$LOG" || {
  echo "GATE GAGAL: cancelled bukan 0"
  exit 1
}
grep -Eq '^ℹ tests [1-9][0-9]*[[:space:]]*$' "$LOG" || {
  echo "GATE GAGAL: jumlah tests tidak valid"
  exit 1
}

echo "GATE LULUS: $(grep -E '^ℹ tests ' "$LOG" | tr -d '\n') | $(grep -E '^ℹ pass ' "$LOG" | tr -d '\n') | $(grep -E '^ℹ fail ' "$LOG" | tr -d '\n') | $(grep -E '^ℹ cancelled ' "$LOG" | tr -d '\n')"