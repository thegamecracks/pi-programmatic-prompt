#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <model> [harbor run options...]" >&2
  exit 2
fi

MODEL="$1"
shift

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
JOBS_DIR="${HARBOR_EVAL_JOBS_DIR:-$SCRIPT_DIR/jobs}"

bun "$SCRIPT_DIR/prepare.ts"
exec harbor run -a pi -m "$MODEL" --jobs-dir "$JOBS_DIR" "$@" -p "$SCRIPT_DIR/.generated"
