# Mem0 Memory for Atelier

The official Mem0 package has an Atelier setup page and a local memory service. The
service connects Atelier's memory-provider interface to an existing Mem0 REST API.
Personal facts and project facts use separate scopes for Codex, Claude Code, Pi,
Kimi, and the built-in agent. The service also loads response preferences and
project rules from the Atelier engine data folder.

## Install

Open **Plugins → Marketplace → Mem0 Memory** in a compatible Atelier build on
Linux x86-64 or ARM64, macOS Apple Silicon, or Windows x64. Enter the URL of your
[Mem0 REST API](https://docs.mem0.ai/open-source/features/rest-api) and, if your
server requires a key, the name of its stored credential, such as `MEM0_API_KEY`. Click **Set up Mem0**.
Atelier displays the commands as it downloads the matching release, verifies and
extracts the executable, and starts the service for the current profile. Pi and
Codex use the same service and the same project memory in that profile.

For manual setup on Linux or macOS with provider protocol v1, download and
extract the [release archive](https://github.com/alexandrie-dev/ah-plugins/releases/tag/mem0-v0.1.1),
install the extracted folder in **Plugins → Install from folder** on Linux, and create `atelier-memory.json` in the active engine data folder.
Pass that exact folder to the service, then restart Atelier. On macOS use
`--standalone` for manual Unix-socket registration.

```sh
./mem0/bin/atelier-mem0 serve "/path/to/active/Atelier/engine"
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
Atelier passes that key through private child-process pipes in managed setup or
through a private Unix socket in manual setup. Omit the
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

Managed setup runs the service as a child of Atelier’s engine and exchanges
requests through private pipes. It starts again when the profile opens. On Unix,
the manual command creates `atelier-memory.sock` and
`atelier-memory-provider.json` in the private engine data folder and pairs with
the installed manifest. To remove a manual registration, stop the service and run
`atelier-mem0 disconnect <engine-data-dir>` to clear the local registration. For a
terminal-only profile, use an engine data folder with permissions `0700` and run
`serve <engine-data-dir> --standalone`.

Keep the existing `atelier-memory.json` and `atelier-memory-id` when migrating
from the in-tree adapter to use the same preferences and Mem0 records. Start a
new chat for memory if the old chat lacks a stable Atelier project scope.

## Build the package

From this directory, run `./build-package.sh <output-directory>`. The archive
contains the verified UI entry and the native service for the build machine's
platform. The service source and Cargo lockfile live in `service/`. The GitHub workflow builds
and exercises native archives for Linux x86-64 and ARM64, macOS Apple Silicon, and Windows x64. Run `python3 smoke-managed.py <archive>` to verify the packaged executable.

Run the local tests from this directory.

```sh
cargo test --locked --manifest-path service/Cargo.toml
```

The integration test exercises authentication, project isolation, and namespace
migration against a loopback Mem0 fixture.
