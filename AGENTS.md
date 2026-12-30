# pi-programmatic-prompt

Pi package whose extension lets `<agent-dir>/programmatic-prompt.ts` author the
session's system prompt. See `README.md` for usage, `GLOSSARY.md` for domain
terms, and `docs/adr/0001-runtime-fixed-prompt-at-extension-layer.md` for the
core design decision.

## Pointers

- **When installing, running tests, checks, formatting, or lint, committing, or
  adding a user-facing change**: read
  [`docs/contributing/development.md`](docs/contributing/development.md).
- **When editing documentation, docstrings, or the docs site config**: read
  [`docs/contributing/zensical.md`](docs/contributing/zensical.md).
- **When changing Pi extension hooks, prompt projection, or extension/session
  runtime lifecycle**: read
  [`docs/contributing/pi-host-internals.md`](docs/contributing/pi-host-internals.md).
- **When editing the prompt snapshot contract, prompt session/resolver,
  stateless preview, or public package interface**: read
  [`docs/contributing/prompt-core-notes.md`](docs/contributing/prompt-core-notes.md).
- **When editing the extension adapter, slash command, build workflow or tool,
  per-runtime state, or integration test harness**: read
  [`docs/contributing/extension-notes.md`](docs/contributing/extension-notes.md).
- **When building or debugging live prompt capture, or editing the CLI, snapshot
  capture handoff, or provider-layer harness**: read
  [`docs/contributing/capture-cli-notes.md`](docs/contributing/capture-cli-notes.md).
- **When locating a module, or adding or moving source files or tests**: read
  [`docs/contributing/package-layout.md`](docs/contributing/package-layout.md).
