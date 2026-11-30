#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "$0")" && pwd)
SCRIPT="$SCRIPT_DIR/git-preflight.sh"
HUB_ROOT=/Users/zag/Documents/ajax-pro-tools

assert_contains() {
  local haystack=$1
  local needle=$2
  [[ "$haystack" == *"$needle"* ]] || {
    echo "ASSERTION FAILED: expected '$needle'." >&2
    echo "$haystack" >&2
    exit 1
  }
}

echo "1. Current safety branch passes"
current_output=$(cd "$SCRIPT_DIR/.." && bash "$SCRIPT" --publish)
assert_contains "$current_output" "Preflight PASSED"

echo "2. Dirty/stale checkout warns in development mode"
set +e
develop_output=$(cd "$HUB_ROOT" && bash "$SCRIPT" --develop 2>&1)
develop_rc=$?
set -e
[[ "$develop_rc" -eq 0 ]] || { echo "$develop_output" >&2; exit 1; }
assert_contains "$develop_output" "Preflight WARNING"

echo "3. Dirty/stale checkout blocks publish mode"
set +e
publish_output=$(cd "$HUB_ROOT" && bash "$SCRIPT" --publish 2>&1)
publish_rc=$?
set -e
[[ "$publish_rc" -eq 1 ]] || { echo "$publish_output" >&2; exit 1; }
assert_contains "$publish_output" "Preflight BLOCKED"

echo "4. Non-AjaxPro remote is rejected before fetch"
test_repo=$(mktemp -d "${TMPDIR:-/tmp}/ajaxpro-preflight-remote.XXXXXX")
trap 'rm -rf "$test_repo"' EXIT
git -C "$test_repo" init -q
git -C "$test_repo" remote add origin https://github.com/example/not-ajaxpro.git
set +e
remote_output=$(cd "$test_repo" && bash "$SCRIPT" --publish 2>&1)
remote_rc=$?
set -e
[[ "$remote_rc" -eq 1 ]] || { echo "$remote_output" >&2; exit 1; }
assert_contains "$remote_output" "not the official AjaxPro Hub repository"

echo "All Git preflight tests passed."
