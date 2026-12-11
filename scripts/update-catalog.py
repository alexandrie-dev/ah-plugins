#!/usr/bin/env python3
"""Pin a committed standalone plugin in marketplace-v2.json without network access."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile


def git(root, *args):
    return subprocess.check_output(["git", "-C", str(root), *args], stderr=subprocess.PIPE)


def digest(data):
    return "sha256:" + hashlib.sha256(data).hexdigest()


def release(root, catalog, name=None, description=None):
    origin = git(root, "remote", "get-url", "origin").decode().strip()
    # Accept both the canonical HTTPS spelling and URLs without the optional .git suffix.
    repository = origin.removeprefix("https://github.com/").removesuffix(".git")
    if not origin.startswith("https://github.com/") or not re.fullmatch(
        r"alexandrie-dev/[a-z0-9._-]{1,100}", repository
    ) or repository.split("/")[1] in (".", "..", "ah-plugins"):
        raise ValueError("origin must be an HTTPS plugin repository in alexandrie-dev.")
    commit = git(root, "rev-parse", "HEAD").decode().strip()
    def blob(path, limit):
        mode = git(root, "ls-tree", commit, "--", path).split(b" ", 1)[0]
        if mode not in (b"100644", b"100755"):
            raise ValueError(f"Expected a committed regular file: {path}")
        size = int(git(root, "cat-file", "-s", f"{commit}:{path}"))
        if size > limit:
            raise ValueError(f"Plugin file is too large: {path}")
        return git(root, "show", f"{commit}:{path}")
    manifest = blob("hoh-package.json", 256 * 1024)
    package = json.loads(manifest)
    ident = package["id"]
    if not isinstance(ident, str) or not re.fullmatch(r"[a-z](?:[a-z0-9-]{0,62}[a-z0-9])?", ident):
        raise ValueError("Invalid plugin ID.")
    version = package["version"]
    if not isinstance(version, str) or not re.fullmatch(
        r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?", version
    ):
        raise ValueError("Invalid plugin version.")
    permissions = package["requestedPermissions"]["ui"]
    if not isinstance(permissions, list) or any(not isinstance(item, str) for item in permissions):
        raise ValueError("Invalid UI permissions.")
    if entry := package.get("ui", {}).get("entry"):
        if not isinstance(entry, str) or any(
            part in ("", ".", "..") or not re.fullmatch(r"[a-zA-Z0-9_.-]+", part)
            for part in entry.split("/")
        ) or not entry.endswith(".js"):
            raise ValueError("Invalid UI entry path.")
        if digest(blob(entry, 1024 * 1024)) != package.get("digest"):
            raise ValueError("Committed UI entry does not match the manifest digest.")
    if not isinstance(catalog, list) or any(not isinstance(item, dict) for item in catalog):
        raise ValueError("Expected a catalog array of objects.")
    ids = [item["id"] for item in catalog]
    if len(set(ids)) != len(ids):
        raise ValueError("Duplicate plugin ID in the catalog.")
    if any(item.get("repository") == repository and item["id"] != ident for item in catalog):
        raise ValueError("Each plugin must have its own repository.")
    previous = next((item for item in catalog if item["id"] == ident), {})
    current_digest = digest(manifest)
    if previous.get("version") == version and previous.get("digest") != current_digest:
        raise ValueError("A published version must retain its manifest digest. Bump the version.")
    history = [value for value in previous.get("previousDigests", []) if value != current_digest]
    if old := previous.get("digest"):
        if old != current_digest and old not in history:
            history.insert(0, old)
    record = dict(id=ident, repository=repository, name=name or previous.get("name"),
                  description=description if description is not None else previous.get("description", ""),
                  version=version, commit=commit, digest=current_digest, permissions=permissions)
    if not isinstance(record["name"], str) or not record["name"].strip():
        raise ValueError("Pass --name for a new plugin.")
    if history:
        record["previousDigests"] = history
    return [record if item["id"] == ident else item for item in catalog] if previous else [*catalog, record]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plugin", type=Path)
    parser.add_argument("--catalog", type=Path, default=Path(__file__).resolve().parents[1] / "marketplace-v2.json")
    parser.add_argument("--name")
    parser.add_argument("--description")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    try:
        catalog = json.loads(args.catalog.read_text(encoding="utf-8")) if args.catalog.exists() else []
        updated = release(args.plugin, catalog, args.name, args.description)
        output = json.dumps(updated, ensure_ascii=False, indent=2) + "\n"
        if args.dry_run:
            print(output, end="")
        else:
            args.catalog.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=args.catalog.parent, delete=False) as stream:
                temporary = Path(stream.name)
                stream.write(output)
            try:
                temporary.replace(args.catalog)
            finally:
                temporary.unlink(missing_ok=True)
    except (OSError, ValueError, KeyError, TypeError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Catalog was not updated: {error}\n")


if __name__ == "__main__":
    main()
