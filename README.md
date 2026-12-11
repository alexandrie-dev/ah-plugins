# Atelier official plugin catalog

Each official plugin has a separate repository in `alexandrie-dev`:

| ID | Source repository |
| --- | --- |
| `cabinet` | [atelier-plugin-cabinet](https://github.com/alexandrie-dev/atelier-plugin-cabinet) |
| `carousel` | [atelier-plugin-carousel](https://github.com/alexandrie-dev/atelier-plugin-carousel) |
| `mem0` | [atelier-plugin-mem0](https://github.com/alexandrie-dev/atelier-plugin-mem0) |

`marketplace-v2.json` on the `marketplace` branch is the catalog for new Atelier
builds. It pins the repository, full commit SHA, manifest SHA-256, version, UI
permissions and prior manifest digests. Plugin packages live at the root of their
own repositories. Optional covers live at `marketplace-cover.webp` in the same
pinned commit. Organization membership alone does not publish a plugin.

After building and checking a plugin locally, commit its runtime files and push
that commit from this computer. Update the catalog from the plugin checkout:

```sh
python3 scripts/update-catalog.py ../Atelier-plugin-sources/atelier-plugin-cabinet --dry-run
python3 scripts/update-catalog.py ../Atelier-plugin-sources/atelier-plugin-cabinet
python3 -m unittest discover -s tests
```

For a new ID, pass `--name` and `--description`. The script reads committed files,
checks the UI digest, rejects changes to a published version's manifest, and
preserves the prior digest chain. It does not publish files or run builds.
Check that the pinned commit is available on GitHub before publishing the
catalog. Refresh Atelier's bundled `official.json` when preparing an app release.

The legacy `marketplace.json`, plugin directories at historical commits and
Mem0 Releases remain available for older Atelier builds. Future plugin changes
belong in their own repositories. Publish new native Mem0 releases in
`atelier-plugin-mem0`, retaining the archive naming convention `mem0-v<version>`.

All development, reviews, tests, builds and release preparation run on this
computer. Do not add remote CI workflows or transfer project files to other
machines for checks.
