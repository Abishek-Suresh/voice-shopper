#!/usr/bin/env bash
# Push main to GitHub. Railway auto-deploys Abishek-Suresh/voice-shopper@main.
set -euo pipefail
cd "$(dirname "$0")/.."

BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [[ "$BRANCH" != "main" ]]; then
  echo "Refuse to ship from branch '$BRANCH' (expected main)." >&2
  exit 1
fi

if [[ -n "$(git status --porcelain)" ]]; then
  MSG="${1:-Ship Voice Shopper updates.}"
  git add -A
  # Never commit secrets
  git reset HEAD -- .env 2>/dev/null || true
  if [[ -n "$(git status --porcelain)" ]]; then
    git commit -m "$MSG"
  fi
fi

git push -u origin HEAD
echo
echo "Pushed $(git rev-parse --short HEAD) → GitHub."
echo "Railway auto-deploys https://voice-shopper-production.up.railway.app/"
echo "Watch: railway dashboard → voice-shopper → Deployments"
