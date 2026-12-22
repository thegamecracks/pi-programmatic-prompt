#!/bin/bash
set -uo pipefail

cd /tests
bun /tests/verify.ts || true

if [ ! -s /logs/verifier/reward.txt ]; then
  mkdir -p /logs/verifier
  echo 0 > /logs/verifier/reward.txt
fi
