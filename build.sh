#!/usr/bin/env bash
set -euo pipefail

repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$repo_dir"

if [[ "$(git rev-parse --show-toplevel)" != "$repo_dir" ]]; then
  echo "Update script must run from the Magic Qboard checkout." >&2
  exit 1
fi
if [[ "$(git branch --show-current)" != main ]]; then
  echo "Update script requires the main branch." >&2
  exit 1
fi

remote_url='https://github.com/kellertobias/magic-cueboard.git'
echo 'Pulling Magic Qboard changes from the public GitHub mirror'
git -c credential.helper= -c core.askPass= -c credential.interactive=never pull --ff-only "$remote_url" main

run_node() {
  if [[ -x /home/keller/.nvm/nvm-exec ]]; then
    NODE_VERSION=22 /home/keller/.nvm/nvm-exec "$@"
  else
    "$@"
  fi
}

# Check the runtime before changing a working installation.
run_node node -e '
  const [major, minor, patch] = process.versions.node.split(".").map(Number);
  if (!(major === 22 && (minor > 22 || (minor === 22 && patch >= 2)) ||
        major === 24 && minor >= 15 || major >= 26)) {
    console.error("Install a supported Node version (nvm install 22) before updating.");
    process.exit(1);
  }
'

echo 'Installing locked dependencies'
# npm ci removes the previous installation first. Keep the live dependencies
# and web build intact if a download fails or the Pi reboots during staging.
stage="$(mktemp -d "$repo_dir/.cueboard-update.XXXXXXXX")"
installed=false
cleanup() {
  if [[ "$installed" != true ]]; then
    for entry in node_modules .next; do
      if [[ -e "$stage/previous-$entry" ]]; then
        if [[ -e "$entry" ]]; then mv "$entry" "$stage/$entry"; fi
        mv "$stage/previous-$entry" "$entry"
      fi
    done
  fi
  # The display service can own generated route-cache entries. A leftover
  # cache must not turn a successful swap into a failed update and skip reload.
  if ! rm -rf -- "$stage"; then
    echo "Warning: some files in the old build cache remain at $stage" >&2
  fi
}
trap cleanup EXIT
git archive HEAD -- src package.json package-lock.json next.config.js postcss.config.js tailwind.config.js tsconfig.json | tar -x -C "$stage"
for env_file in .env .env.local .env.production .env.production.local; do
  if [[ -f "$env_file" ]]; then cp "$env_file" "$stage/"; fi
done
(
  cd "$stage"
  run_node npm ci --include=dev --no-audit --no-fund
  echo 'Building Magic Qboard'
  run_node npm run build
  test -x node_modules/.bin/concurrently
  test -x node_modules/.bin/tsx
  test -s .next/BUILD_ID
  # npm start prepends this folder to PATH. Use the same Node as the build
  # even when the display service starts npm under an older system Node.
  runtime="$(run_node node -p 'process.execPath')"
  test -x "$runtime"
  ln -s "$runtime" node_modules/.bin/node
)
for entry in node_modules .next; do
  if [[ -e "$entry" ]]; then mv "$entry" "$stage/previous-$entry"; fi
  mv "$stage/$entry" "$entry"
done
installed=true

echo 'Software updated successfully. Restart the server to use the new build.'
