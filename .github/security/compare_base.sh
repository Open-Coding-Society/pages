#!/bin/bash
# Prints the commit to compare with, so that only problems a change brings in can fail the security check.
#   pull request  the tip of the branch it goes into (GitHub checks out the merge of the two)
#   push          what the branch was before the push
#   weekly run    the branch eight days ago
# Usage: EVENT=<event name> BEFORE=<sha, for a push> compare_base.sh
set -euo pipefail

case "${EVENT:?}" in
  pull_request)
    # Without a second parent this is not the merge commit, and comparing with HEAD^1 would hide earlier commits.
    git rev-parse --verify --quiet 'HEAD^2' >/dev/null || { echo "Expected the pull request's merge commit" >&2; exit 1; }
    git rev-parse 'HEAD^1'
    ;;
  push)
    if [[ "${BEFORE:-}" =~ ^[0-9a-f]{40}$ ]] && git merge-base --is-ancestor "$BEFORE" HEAD 2>/dev/null; then
      echo "$BEFORE"
    else
      git rev-parse 'HEAD^1' # a new or rewritten branch
    fi
    ;;
  *)
    base=$(git rev-list -1 --first-parent --before='8 days ago' HEAD)
    echo "${base:?No commit older than eight days}"
    ;;
esac
