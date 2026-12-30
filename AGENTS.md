# pi-programmatic-prompt

Pi package whose extension lets `<agent-dir>/programmatic-prompt.ts` author the
session's system prompt. See `README.md` for usage, `GLOSSARY.md` for domain
terms, and `docs/adr/0001-runtime-fixed-prompt-at-extension-layer.md` for the
core design decision.

## Tooling

Use Bun 1.5+. Run install, tests, checks, formatting, lint, pre-commit hooks,
and docs builds with the commands in
[`docs/contributing/development.md`](docs/contributing/development.md).

- `tsconfig.json` extends both `@tsconfig/bun` and `@tsconfig/strictest`, so
  strict flags such as `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes` are on.
- `bun check` is Bun's native TypeScript typechecker, not Biome or `tsc`. It
  fails with TS18003 when the project has no TypeScript inputs, so keep at least
  `src/extension.ts` in the tsconfig include set.
- `bun lint` loads `eslint-plugin-jsdoc` from `bunfig.toml` to require JSDoc on
  modules, declarations, interfaces/types, interface fields, and top-level
  constants in source and examples, including `@param`, `@returns`, and
  `@throws` tags where TypeDoc records them; tests are exempt.
- `bunfig.toml` ([docs](https://bun.com/docs/runtime/bunfig.md)) configures the
  formatter, linter, test coverage, and install policy.
- Add notable user-facing changes under `## [Unreleased]` in `CHANGELOG.md`.
- **Editing docs or API docstrings**: see
  [`docs/contributing/zensical.md`](docs/contributing/zensical.md). Build and
  validate with `./scripts/docs.sh build --clean --strict`; TypeDoc generates
  the API reference during the docs build.

## References

- **When changing Pi extension hooks, prompt projection, or extension/session
  runtime lifecycle**: start with Pi's host extension docs at
  `node_modules/@earendil-works/pi-coding-agent/docs/extensions.md`, then
  inspect only targeted host sources such as `dist/core/extensions/runner.js`
  and `dist/core/system-prompt.js`. Skip `dist/bundle/chunks/` (minified) and
  `*.map` files (generated source maps): both produce unusable search output.
- **When building or debugging live prompt capture**: read `src/live-session.ts`
  and `docs/contributing/agent-notes.md` for the network-free harness,
  provider-layer capture, and `streamOptions` gotchas.
- **When editing the resolver, extension adapter, test harness, preview CLI, or
  examples**: read `docs/contributing/agent-notes.md` for failure modes and
  harness details.

## Package layout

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
