#!/usr/bin/env bash
# Comma-separated logic files a PR must leave without surviving mutants: every changed
# source file plus the source file behind every changed test. What boots the app, drives
# the camera or builds the DOM stays out, as do contracts and test helpers.
set -euo pipefail
base="$1"
# A deleted test counts too: removing it can leave its source with surviving mutants.
git diff --name-only --diff-filter=AMRD "$base"...HEAD -- src |
  while read -r f; do
    case "$f" in
      */__tests__/*.test.ts)
        src="${f/\/__tests__\//\/}"
        src="${src%.test.ts}.ts"
        [ -f "$src" ] && echo "$src"
        ;;
      *) [ -f "$f" ] && echo "$f" ;;
    esac
  done |
  grep -E '^src/.*\.ts$' |
  grep -vE '\.d\.ts$|/__tests__/|^src/test/|^src/main\.ts$|^src/presentation/App\.ts$|^src/presentation/components/|^src/presentation/themeAttribute\.ts$|^src/infrastructure/vision/MediaPipeLandmarkSource\.ts$|^src/infrastructure/persistence/InMemoryCustomSignRepository\.ts$|^src/bootstrap/Container\.ts$' |
  sort -u | paste -sd, -
