#!/bin/bash
# Runs this repository's own rules (semgrep/) and keeps only what is new since a commit. Needs Docker and no account.
#   scan_rules.sh test                 check the rules on their samples
#   scan_rules.sh new COMMIT OUT.sarif  what the code has now and did not have at COMMIT (commit your work first)
#   scan_rules.sh all                  everything in the current code, old findings too
set -euo pipefail

# Semgrep 1.190.0, pinned by digest. It gets no network, so it can not send code anywhere.
image=semgrep/semgrep@sha256:7addb2e70ff1a67e571b3b5ace219c6148b3cb0ba533008a6e1cf5d6ef164402
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
repo=$(git -C "$here" rev-parse --show-toplevel)

# With a commit to compare with, semgrep checks that commit out for a moment, so it reads a copy of the rules.
rules=$(mktemp -d)
trap 'rm -rf "$rules"' EXIT
cp -R "$here/semgrep/." "$rules/"

semgrep() {
  docker run --rm --network none --user "$(id -u):$(id -g)" --env HOME=/tmp \
    --volume "$repo:/src" --volume "$rules:/rules:ro" --workdir /src "$image" \
    semgrep scan --metrics=off --disable-version-check "$@"
}

case "${1:-}" in
  test) semgrep --test /rules ;;
  new) semgrep --quiet --config /rules --exclude /.github/security/semgrep --baseline-commit "${2:?commit}" --sarif > "${3:?output file}" ;;
  all) semgrep --config /rules --exclude /.github/security/semgrep ;;
  *) sed -n '2,5s/^# //p' "${BASH_SOURCE[0]}" >&2; exit 2 ;;
esac
