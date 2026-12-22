#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"
git add -A -- .
if ! git diff --cached --quiet -- .; then
  git commit --only -m "${1:-Update channels}" -- .
fi
git push
