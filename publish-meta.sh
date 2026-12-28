#!/usr/bin/env bash
# Run from the repository root. Only public metagame JSON is published.
set -euo pipefail
export LC_ALL=C
repo=https://github.com/Easysideboard-mtg/Version1.git
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cp refresh.mjs worker.mjs tcdecks.mjs "$work/"
mkdir "$work/docs"
cp docs/{metagame,results}.js "$work/docs/"
cd "$work"
git clone -q --depth 1 --single-branch -b metagame-data "$repo" live
status=0
unset MTG_FIXTURES
node refresh.mjs "$@" || status=$?
cd live
git add -- Modern.json Legacy.json Premodern.json Pioneer.json Standard.json Pauper.json Modern15.json
if ! git diff --cached --quiet; then
  git -c user.name=EasySideboard -c user.email=codex@localhost commit -qm 'Actualizar metagame de MTGDecks y TC Decks'
  git push origin HEAD:metagame-data
  test "$(git rev-parse HEAD)" = "$(git ls-remote origin refs/heads/metagame-data | cut -f1)"
fi
exit "$status"
