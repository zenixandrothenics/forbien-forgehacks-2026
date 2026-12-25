#!/usr/bin/env bash
set -euo pipefail

# Publish the contents of `forbien-web` to the `gh-pages` branch (root)
# Usage: ./scripts/publish-gh-pages.sh

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORKTREE="/tmp/forbien-gh-pages"

echo "Preparing worktree at $WORKTREE"
if [ -d "$WORKTREE" ]; then
  rm -rf "$WORKTREE"
fi

# Ensure branch exists (create or reset)
git fetch origin || true
if git show-ref --verify --quiet refs/heads/gh-pages; then
  git branch -f gh-pages origin/gh-pages 2>/dev/null || true
else
  git branch gh-pages || true
fi

git worktree add "$WORKTREE" gh-pages --force
rm -rf "$WORKTREE"/*

echo "Copying site files"
cp -a "$REPO_ROOT/forbien-web/". "$WORKTREE/" || true

# Ensure CNAME is present at root
if [ -f "$REPO_ROOT/forbien-web/CNAME" ]; then
  cp "$REPO_ROOT/forbien-web/CNAME" "$WORKTREE/"
fi

cd "$WORKTREE"

git add -A
if git diff --cached --quiet; then
  echo "No changes to publish. Exiting."
else
  git -c user.email="actions@users.noreply.github.com" -c user.name="forbien-publisher" commit -m "Publish forbien-web to gh-pages"
fi

echo "Pushing to origin gh-pages (force)"
git push -u origin gh-pages --force

echo "Done. Visit your repository Pages settings to confirm the custom domain and HTTPS provisioning."
