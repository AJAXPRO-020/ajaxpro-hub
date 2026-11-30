#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "$0")" && pwd)
SCRIPT="$SCRIPT_DIR/git-preflight.sh"
TEST_ROOT=$(mktemp -d "${TMPDIR:-/tmp}/ajaxpro-preflight-test.XXXXXX")
trap 'rm -rf "$TEST_ROOT"' EXIT

assert_contains() {
  local haystack=$1
  local needle=$2
  [[ "$haystack" == *"$needle"* ]] || {
    echo "ASSERTION FAILED: expected '$needle'." >&2
    echo "$haystack" >&2
    exit 1
  }
}

assert_success() {
  local actual=$1
  [[ "$actual" -eq 0 ]] || { echo "ASSERTION FAILED: expected success, got $actual." >&2; exit 1; }
}

assert_failure() {
  local actual=$1
  [[ "$actual" -eq 1 ]] || { echo "ASSERTION FAILED: expected blocking exit 1, got $actual." >&2; exit 1; }
}

git config --global user.name >/dev/null 2>&1 || git config --global user.name "AjaxPro preflight test"
git config --global user.email >/dev/null 2>&1 || git config --global user.email "preflight-test@ajaxpro.local"

SEED="$TEST_ROOT/seed"
BARE="$TEST_ROOT/origin.git"
CLONE="$TEST_ROOT/clone"
WRONG="$TEST_ROOT/wrong"

git init -q "$SEED"
git -C "$SEED" checkout -q -b main
printf 'initial\n' > "$SEED/fixture.txt"
git -C "$SEED" add fixture.txt
git -C "$SEED" commit -q -m "Initial preflight fixture"
git init -q --bare "$BARE"
git -C "$SEED" remote add origin "$BARE"
git -C "$SEED" push -q -u origin main

git clone -q "$BARE" "$CLONE"
git -C "$CLONE" remote set-url origin https://github.com/AJAXPRO-020/ajaxpro-hub.git

# Make the official-looking URL resolve to the temporary local bare repository.
export GIT_CONFIG_COUNT=1
export GIT_CONFIG_KEY_0=url."$BARE".insteadOf
export GIT_CONFIG_VALUE_0=https://github.com/AJAXPRO-020/ajaxpro-hub.git

echo "1. Clean task branch passes"
git -C "$CLONE" switch -q -c codex/preflight-test
clean_output=$(cd "$CLONE" && bash "$SCRIPT" --publish)
assert_contains "$clean_output" "Preflight PASSED"

echo "2. Dirty checkout warns without failing development"
printf 'local change\n' >> "$CLONE/fixture.txt"
set +e
dirty_output=$(cd "$CLONE" && bash "$SCRIPT" --develop 2>&1)
dirty_rc=$?
set -e
assert_success "$dirty_rc"
assert_contains "$dirty_output" "Preflight WARNING"
git -C "$CLONE" checkout -q -- fixture.txt

echo "3. Stale checkout warns in development and blocks publishing"
printf 'remote change\n' >> "$SEED/fixture.txt"
git -C "$SEED" add fixture.txt
git -C "$SEED" commit -q -m "Advance preflight fixture"
git -C "$SEED" push -q origin main
set +e
stale_develop_output=$(cd "$CLONE" && bash "$SCRIPT" --develop 2>&1)
stale_develop_rc=$?
stale_publish_output=$(cd "$CLONE" && bash "$SCRIPT" --publish 2>&1)
stale_publish_rc=$?
set -e
assert_success "$stale_develop_rc"
assert_contains "$stale_develop_output" "Preflight WARNING"
assert_failure "$stale_publish_rc"
assert_contains "$stale_publish_output" "Preflight BLOCKED"

echo "4. PREFLIGHT_BASE cannot select another baseline"
set +e
override_output=$(cd "$CLONE" && PREFLIGHT_BASE=codex/preflight-test bash "$SCRIPT" --publish 2>&1)
override_rc=$?
set -e
assert_failure "$override_rc"
assert_contains "$override_output" "origin/main"

echo "5. Non-AjaxPro remote is rejected"
git init -q "$WRONG"
git -C "$WRONG" remote add origin https://github.com/example/not-ajaxpro.git
set +e
wrong_output=$(cd "$WRONG" && bash "$SCRIPT" --publish 2>&1)
wrong_rc=$?
set -e
assert_failure "$wrong_rc"
assert_contains "$wrong_output" "not the official AjaxPro Hub repository"

echo "All Git preflight tests passed."
