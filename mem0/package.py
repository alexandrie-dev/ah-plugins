"""Package an already-built Mem0 service for its native platform."""

import argparse
import hashlib
import json
from pathlib import Path
import platform
import tarfile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binary", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    source = Path(__file__).resolve().parent
    os_name = platform.system().lower()
    arch = platform.machine().lower().replace("amd64", "x86_64")
    if os_name == "darwin" and arch == "aarch64":
        arch = "arm64"
    suffix = ".exe" if os_name == "windows" else ""
    manifest = json.loads((source / "hoh-package.json").read_text(encoding="utf-8"))
    script = source / "dist/ui.js"
    if manifest["digest"] != f"sha256:{hashlib.sha256(script.read_bytes()).hexdigest()}":
        raise SystemExit("The Mem0 UI digest does not match the manifest.")

    args.output.mkdir(parents=True, exist_ok=True)
    name = f"atelier-mem0-{manifest['version']}-{os_name}-{arch}.tar.gz"
    archive = args.output / name
    files = [
        (source / "hoh-package.json", "hoh-package.json", 0o644),
        (source / "README.md", "README.md", 0o644),
        (script, "dist/ui.js", 0o644),
        (args.binary, f"bin/atelier-mem0{suffix}", 0o755),
    ]
    with tarfile.open(archive, "w:gz", format=tarfile.USTAR_FORMAT) as pack:
        for path, entry, mode in files:
            info = tarfile.TarInfo(f"mem0/{entry}")
            info.size = path.stat().st_size
            info.mode = mode
            with path.open("rb") as stream:
                pack.addfile(info, stream)

    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    archive.with_name(f"{name}.sha256").write_text(f"{digest}  {name}\n", encoding="ascii", newline="\n")
    print(archive)


if __name__ == "__main__":
    main()
