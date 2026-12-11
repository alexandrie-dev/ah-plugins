# Legacy Atelier plugin catalogs

Current Atelier discovers official plugins directly in the
[alexandrie-dev organization](https://github.com/alexandrie-dev), using the
`atelier-plugin` repository topic and each repository's own `marketplace.json`.
Adding a plugin or publishing a new version does not require changing this repository
or rebuilding Atelier. See the [publication workflow](https://github.com/alexandrie-dev/alexandrie-atelier/blob/main/docs/plugin-repositories.md).

Official standalone repositories:

| Plugin | Repository |
| --- | --- |
| Cabinet | [atelier-plugin-cabinet](https://github.com/alexandrie-dev/atelier-plugin-cabinet) |
| Review Carousel | [atelier-plugin-carousel](https://github.com/alexandrie-dev/atelier-plugin-carousel) |
| Mem0 Memory | [atelier-plugin-mem0](https://github.com/alexandrie-dev/atelier-plugin-mem0) |

This repository retains `marketplace.json`, `marketplace-v2.json`, legacy covers
and Git history for older Atelier builds. Their pinned historical package commits
and native Releases remain available. Do not remove them while those clients are
supported. The existing update-catalog.py helper is for legacy catalogs only.

For current clients, commit ready runtime files in the plugin repository, prepare
its own publication with scripts/publish-plugin.py from an Atelier checkout,
commit and push marketplace.json on that repository's default branch, and set
its atelier-plugin topic. Native Mem0 releases also belong in its own repository.

All development, reviews, tests, builds and release preparation run on this
computer. GitHub hosts published source and artifacts; no remote CI is used.
