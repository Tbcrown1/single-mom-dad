#!/usr/bin/env bash
# Push this project to its OWN GitHub repository (separate from anything else you have).
# 1) Create an EMPTY repo on GitHub, e.g. https://github.com/YOUR-USER/single-mom-and-dad-frontend
# 2) Run:   bash push-to-github.sh https://github.com/YOUR-USER/single-mom-and-dad-frontend.git
set -euo pipefail

REMOTE="${1:-}"
if [ -z "$REMOTE" ]; then
  echo "Usage: bash push-to-github.sh <repo-url>"; exit 1
fi

node scripts/check.mjs

[ -d .git ] || git init -b main
git add -A
git commit -m "Initial commit: single mom&dad frontend" || echo "(nothing new to commit)"
git branch -M main
git remote remove origin 2>/dev/null || true
git remote add origin "$REMOTE"
git push -u origin main
echo "Done. Your code is now on GitHub."
