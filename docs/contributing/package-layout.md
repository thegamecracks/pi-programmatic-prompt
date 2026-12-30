# Package layout

Reference map of the repository's modules and fixtures. Load this when locating
a module, or when adding or moving source files or tests.

- `src/index.ts`: public package interface re-exporting the snapshot contract,
  prompt session, and stateless spec resolver.
- `scripts/docs.sh`, `zensical.toml`, `typedoc.json`: documentation build
  staging, site configuration, and API reference generation.
- `src/prompt-snapshot.ts`, `src/prompt-session.ts`, `src/prompt-preview.ts`:
  snapshot contract, cached resolver, and stateless preview classification.
- `src/extension.ts`, `src/extension-runtime.ts`, `src/extension-commands.ts`,
  `src/build-prompt.ts`, `src/build-tool.ts`: Pi extension adapter, per-runtime
  state, `/programmatic-prompt` slash command, build workflow kickoff, and
  build-session preview tool.
- `src/capture.ts`, `src/live-session.ts`, `src/cli.ts`: snapshot capture
  handoff, network-free live session harness, and prompt CLI adapters.
- `tests/*.test.ts`: unit and integration tests.
- `docs/examples/`: sample spec and snapshot fixture.
