# Mem0 Memory for Atelier

The official Mem0 package has an Atelier setup page and a local memory service. The
service connects Atelier's memory-provider interface to an existing Mem0 REST API.
Personal facts and project facts use separate scopes for Codex, Claude Code, Pi,
Kimi, and the built-in agent. The service also loads response preferences and
project rules from the Atelier engine data folder.

## Install

Use an Atelier build for Linux with external memory provider protocol v1. The
published Linux x86_64 executable requires glibc 2.38 or newer. You can build the
service from source on other compatible systems.

1. Download and extract the [Mem0 release archive](https://github.com/alexandrie-dev/ah-plugins/releases/tag/mem0-v0.1.0).
   Install **Mem0 Memory** from Marketplace or select the extracted `mem0` folder
   in **Plugins → Install from folder**.
2. Set up a [Mem0 OSS REST server](https://docs.mem0.ai/open-source/features/rest-api)
   and create `atelier-memory.json` in the Atelier engine data folder. A typical
   Linux location is `~/.local/share/local.hoh.desktop/engine`.
3. Run the service from the extracted archive. Keep the service running and
   restart Atelier to load the registration.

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
  "projects": {
    "project-id-from-atelier": {
      "rules": ["Report blockers as soon as they appear"],
      "autoCapture": false
    }
  }
}
```

Save the Mem0 key under `credentialRef` in the `refs` section of the engine's
`.credentials.yaml`, or supply it in the environment when starting Atelier.
Atelier passes that key through a private Unix socket for Mem0 requests. Omit the
reference for a Mem0 server with authentication disabled. Use HTTPS for addresses
outside loopback.

## Use memory

In a new chat, use **Remember about me: …** to save a personal fact or
**Remember for this project: …** to save a fact in the current project. Use
**Запомни обо мне: …** and **Запомни для этого проекта: …** for Russian prompts.
Open **Plugins → Mem0 Memory → Conversation memory** after a turn to see its
project ID and last memory action.

Enable `autoCapturePersonal` for personal chats or `projects[<id>].autoCapture`
for a specific project to extract facts from completed turns. Chats with memory
send a bounded excerpt of the current text to Mem0 for search. Local response
preferences and project rules work when you omit the server endpoint. Restart
the service and Atelier after editing `atelier-memory.json`.

## Registration and migration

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

Run the local tests from this directory.

```sh
cargo test --locked --manifest-path service/Cargo.toml
```

The integration test exercises authentication, project isolation, and namespace
migration against a loopback Mem0 fixture.
