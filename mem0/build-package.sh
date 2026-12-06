#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 1 ]]; then
    printf 'Usage: %s <output-directory>\n' "$0" >&2
    exit 2
fi

source_dir=$(cd "$(dirname -- "$0")" && pwd)
mkdir -p -- "$1"
output_dir=$(cd "$1" && pwd)
target_dir=${CARGO_TARGET_DIR:-"$output_dir/target"}
cargo build --locked --release --manifest-path "$source_dir/service/Cargo.toml" --target-dir "$target_dir"
python3 "$source_dir/package.py" "$target_dir/release/atelier-mem0" "$output_dir"
