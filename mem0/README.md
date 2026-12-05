# Mem0 Memory for Atelier

The official Mem0 package has an Atelier setup page and a local memory service. The
service connects Atelier's memory-provider interface to an existing Mem0 REST API.
Personal facts and project facts use separate scopes for Codex, Claude Code, Pi,
Kimi, and the built-in agent. The service also loads response preferences and
project rules from the Atelier engine data folder.

## Install

1. Use an Atelier build for Linux that supports external memory providers. Extract the
   Mem0 release archive and install its `mem0` folder in **Plugins → Install from folder**.
2. Start a Mem0 REST server and create `atelier-memory.json` in the engine data
   folder. A typical Linux location is `~/.local/share/local.hoh.desktop/engine`.
3. Run the service from the extracted archive and restart Atelier.

```sh
./mem0/bin/atelier-mem0 serve "${XDG_DATA_HOME:-$HOME/.local/share}/local.hoh.desktop/engine"
```

```json
{
  "enabled": true,
  "endpoint": "http://127.0.0.1:8888",
  "credentialRef": "MEM0_API_KEY",
  "responsePreferences": ["Start with the conclusion"],
  "autoCapturePersonal": false,
  "projects": {}
}
```

Atelier resolves `credentialRef` in its existing credential store or environment.
It supplies that key through a private Unix socket for Mem0 requests. Omit the
reference for a Mem0 server with authentication disabled. Use HTTPS for a
non-loopback Mem0 server.

The service creates `atelier-memory.sock` and `atelier-memory-provider.json` in
the private engine data folder and pairs with the installed manifest. Removing the
package through Atelier stops its memory requests. Stop the service and run
`atelier-mem0 disconnect <engine-data-dir>` to clear the local registration. For a
terminal-only profile, use an engine data folder with permissions `0700` and run
`serve <engine-data-dir> --standalone`.

Keep the existing `atelier-memory.json` and `atelier-memory-id` when migrating
from the in-tree adapter to use the same preferences and Mem0 records. Start a
new chat for memory if the old chat lacks a stable Atelier project scope.

## Build the package

From this directory, run `./build-package.sh <output-directory>`. The archive
contains the verified UI entry and the native service for the build machine's
platform. The service source and Cargo lockfile live in `service/`.

To test the service locally, run `cargo test --locked --manifest-path
service/Cargo.toml`. The integration test exercises the provider with a loopback
Mem0 fixture, including authentication, project isolation, and namespace migration.
