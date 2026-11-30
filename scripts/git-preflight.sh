#!/usr/bin/env bash
set -euo pipefail

# Read-only by default. The handoff command only creates a new worktree from
# origin/main; it never resets, stashes, deletes, or changes the current one.

MODE=develop
HANDOFF_PATH=
REMOTE=${PREFLIGHT_REMOTE:-origin}
BASE=${PREFLIGHT_BASE:-main}

usage() {
  cat <<'EOF'
Usage:
  npm run preflight                         Check for local development
  bash scripts/git-preflight.sh --publish   Strict check before merge/deploy
  bash scripts/git-preflight.sh --prepare-worktree PATH
                                             Create a fresh task worktree

Development mode reports stale or dirty state as warnings. Publish mode
returns non-zero for any unsafe state. Existing worktrees are never changed.
EOF
}

while (($#)); do
  case "$1" in
    --publish) MODE=publish ;;
    --develop) MODE=develop ;;
    --prepare-worktree)
      [[ $# -ge 2 ]] || { echo "ERROR: --prepare-worktree needs a path." >&2; exit 2; }
      HANDOFF_PATH=$2
      shift
      ;;
    --help|-h) usage; exit 0 ;;
    *) echo "ERROR: unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

if ! ROOT=$(git rev-parse --show-toplevel 2>/dev/null); then
  echo "ERROR: not inside an AjaxPro Git worktree." >&2
  exit 1
fi
cd "$ROOT"
REMOTE_REF="$REMOTE/$BASE"

if ! git fetch --quiet "$REMOTE" "$BASE"; then
  echo "ERROR: could not refresh $REMOTE_REF." >&2
  exit 1
fi

if [[ -n "$HANDOFF_PATH" ]]; then
  if [[ -e "$HANDOFF_PATH" ]]; then
    echo "ERROR: handoff path already exists: $HANDOFF_PATH" >&2
    exit 1
  fi
  handoff_name=$(basename "$HANDOFF_PATH" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9._-]/-/g')
  branch="codex/preflight-$handoff_name"
  if git show-ref --verify --quiet "refs/heads/$branch"; then
    echo "ERROR: branch already exists: $branch" >&2
    exit 1
  fi
  git worktree add -b "$branch" "$HANDOFF_PATH" "$REMOTE_REF"
  echo "Created fresh task worktree: $HANDOFF_PATH"
  echo "Branch: $branch"
  exit 0
fi

HEAD_SHA=$(git rev-parse HEAD)
BASE_SHA=$(git rev-parse "$REMOTE_REF")
BRANCH=$(git symbolic-ref --quiet --short HEAD || true)
read -r BEHIND AHEAD < <(git rev-list --left-right --count "$REMOTE_REF...HEAD")
DIRTY=$(git status --porcelain)

echo "AjaxPro Git preflight ($MODE)"
echo "  worktree: $ROOT"
echo "  branch:   ${BRANCH:-detached}"
echo "  commit:   ${HEAD_SHA:0:12}"
echo "  baseline: ${BASE_SHA:0:12} ($REMOTE_REF)"
echo "  relation: ${BEHIND} behind, ${AHEAD} ahead"

issues=()
[[ -z "$BRANCH" ]] && issues+=("detached HEAD")
[[ "$BRANCH" == "$BASE" ]] && issues+=("direct work on $BASE")
(( BEHIND > 0 )) && issues+=("checkout is behind $REMOTE_REF")
[[ -n "$DIRTY" ]] && issues+=("uncommitted changes")

if ((${#issues[@]} == 0)); then
  echo "Preflight PASSED: safe baseline for new work."
  exit 0
fi

if [[ -n "$DIRTY" ]]; then
  echo "  local changes:"
  git status --short
fi

if [[ "$MODE" == publish ]]; then
  printf 'Preflight BLOCKED: %s\n' "$(IFS='; '; echo "${issues[*]}")" >&2
  echo "No merge, push, or deployment should be started from this worktree." >&2
  exit 1
fi

printf 'Preflight WARNING: %s\n' "$(IFS='; '; echo "${issues[*]}")"
echo "For new work, use --prepare-worktree PATH. For merge/deploy, rerun with --publish."
exit 10
