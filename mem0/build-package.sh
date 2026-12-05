#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 1 ]]; then
    printf 'Usage: %s <output-directory>\n' "$0" >&2
    exit 2
fi

source_dir=$(cd "$(dirname -- "$0")" && pwd)
mkdir -p -- "$1"
output_dir=$(cd "$1" && pwd)
stage="$output_dir/package/mem0"
target_dir=${CARGO_TARGET_DIR:-"$output_dir/target"}
version=$(sed -n 's/^version = "\(.*\)"$/\1/p' "$source_dir/service/Cargo.toml")
archive="$output_dir/atelier-mem0-$version-$(uname -s | tr '[:upper:]' '[:lower:]')-$(uname -m).tar.gz"

cargo build --locked --release --manifest-path "$source_dir/service/Cargo.toml" --target-dir "$target_dir"
mkdir -p -- "$stage/bin" "$stage/dist"
install -m 0755 "$target_dir/release/atelier-mem0" "$stage/bin/atelier-mem0"
install -m 0644 "$source_dir/hoh-package.json" "$source_dir/README.md" "$stage/"
install -m 0644 "$source_dir/dist/ui.js" "$stage/dist/ui.js"
tar -czf "$archive" -C "$output_dir/package" \
    mem0/hoh-package.json mem0/README.md mem0/dist/ui.js mem0/bin/atelier-mem0
printf '%s\n' "$archive"
