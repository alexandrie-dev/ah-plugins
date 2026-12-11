import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("catalog", Path(__file__).resolve().parents[1] / "scripts/update-catalog.py")
catalog = importlib.util.module_from_spec(spec)
spec.loader.exec_module(catalog)


class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.git("init", "-b", "main")
        self.git("config", "user.name", "nvrxq")
        self.git("config", "user.email", "92274250+nvrxq@users.noreply.github.com")
        self.git("remote", "add", "origin", "https://github.com/alexandrie-dev/atelier-plugin-example.git")
        self.manifest = {"id": "example", "version": "1.0.0", "requestedPermissions": {"ui": ["page"]},
                         "ui": {"entry": "dist/ui.js"}}
        self.save()

    def git(self, *args):
        return catalog.git(self.root, *args)

    def save(self, script=b"export function mount(root) {}"):
        (self.root / "dist").mkdir(exist_ok=True)
        (self.root / "dist/ui.js").write_bytes(script)
        self.manifest["digest"] = "sha256:" + hashlib.sha256(script).hexdigest()
        (self.root / "hoh-package.json").write_text(json.dumps(self.manifest))
        self.git("add", ".")
        self.git("commit", "-m", "Save package")

    def test_pins_committed_bytes_and_preserves_updates_and_repository_migration(self):
        first = catalog.release(self.root, [], "Example")[0]
        self.assertEqual(first["commit"], self.git("rev-parse", "HEAD").decode().strip())
        self.assertEqual(first["repository"], "alexandrie-dev/atelier-plugin-example")
        (self.root / "dist/ui.js").write_bytes(b"uncommitted change")
        self.assertEqual(catalog.release(self.root, [first])[0], first)
        self.git("remote", "set-url", "origin", "https://github.com/alexandrie-dev/renamed-example.git")
        moved = catalog.release(self.root, [first])[0]
        self.assertEqual(moved["digest"], first["digest"])
        self.assertNotIn("previousDigests", moved)
        self.manifest["version"] = "1.1.0"
        self.save(b"export function mount(root) { root.textContent = 'New'; }")
        updated = catalog.release(self.root, [moved])[0]
        self.assertEqual(updated["previousDigests"], [first["digest"]])
        self.assertEqual(catalog.release(self.root, [updated])[0], updated)

    def test_rejects_changed_published_version_or_broken_committed_entry(self):
        first = catalog.release(self.root, [], "Example")[0]
        self.save(b"export function mount(root) { root.textContent = 'Changed'; }")
        with self.assertRaisesRegex(ValueError, "Bump the version"):
            catalog.release(self.root, [first])
        (self.root / "dist/ui.js").write_bytes(b"tampered")
        self.git("add", ".")
        self.git("commit", "-m", "Break the digest")
        with self.assertRaisesRegex(ValueError, "does not match"):
            catalog.release(self.root, [first])

    def test_rejects_unofficial_origins_and_duplicate_ids(self):
        for origin in ["https://github.com/other/example.git", "https://github.com/alexandrie-dev/ah-plugins.git",
                       "https://github.com/alexandrie-dev/example?ref=main", "git@github.com:alexandrie-dev/example.git"]:
            self.git("remote", "set-url", "origin", origin)
            with self.assertRaisesRegex(ValueError, "HTTPS plugin repository"):
                catalog.release(self.root, [], "Example")
        self.git("remote", "set-url", "origin", "https://github.com/alexandrie-dev/example.git")
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            catalog.release(self.root, [{"id": "example"}, {"id": "example"}])
        with self.assertRaisesRegex(ValueError, "own repository"):
            catalog.release(self.root, [{"id": "other", "repository": "alexandrie-dev/example"}])


if __name__ == "__main__":
    unittest.main()
