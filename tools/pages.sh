#!/bin/sh
# Builds the game and puts the single file online with GitHub Pages (branch gh-pages). Usage: sh tools/pages.sh
set -e
cd "$(dirname "$0")/.."
npm run build
mkdir -p dist/web && cp dist/還山.html dist/web/index.html
page=$(git hash-object -w dist/web/index.html)
empty=$(printf '' | git hash-object -w --stdin)
tree=$(printf '100644 blob %s\t.nojekyll\n100644 blob %s\tindex.html\n' "$empty" "$page" | git mktree)
git fetch -q origin
parent=$(git rev-parse -q --verify refs/remotes/origin/gh-pages || true)
commit=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "Publish $(git rev-parse --short HEAD)")
git push origin "$commit:refs/heads/gh-pages"
