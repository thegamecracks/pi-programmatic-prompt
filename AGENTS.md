# pi-programmatic-prompt

Pi package whose extension lets `<agent-dir>/programmatic-prompt.ts` author the
session's system prompt. See `README.md` for usage, `GLOSSARY.md` for domain
terms, and `docs/adr/0001-runtime-fixed-prompt-at-extension-layer.md` for the
core design decision.

## Tooling

Use Bun 1.5+ ([docs](https://bun.com/llms.txt)) for dependencies, scripts, and
[tests](https://bun.com/docs/test.md):

```sh
bun install
bun test
bun run check   # native bun check typechecker against tsconfig.json
bun run fmt     # bun fmt (writes)
bun run fmt:check
bun run lint
```

- `tsconfig.json` extends both `@tsconfig/bun` and `@tsconfig/strictest`, so
  strict flags such as `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes` are on.
- `bun check` ([docs](https://bun.com/docs/runtime/check.md)) is Bun's native
  TypeScript typechecker, not Biome or `tsc`; run it through `bun run check`,
  which passes `-p tsconfig.json`.
- `bun fmt` ([docs](https://bun.com/docs/format.md)) and `bun lint`
  ([docs](https://bun.com/docs/lint.md)) are Bun's native formatter and linter.
  `bun lint` loads `eslint-plugin-jsdoc` from `bunfig.toml` to require JSDoc on
  modules, declarations, interfaces/types, interface fields, and top-level
  constants in source and examples; tests are exempt.
- `bun check` fails with TS18003 when the project has no TypeScript inputs; keep
  at least `src/extension.ts` in the tsconfig include set.
- `bunfig.toml` ([docs](https://bun.com/docs/runtime/bunfig.md)) configures the
  formatter, linter, test coverage, and install policy.
- prek ([docs](https://prek.j178.dev/llms.txt)) is the pre-commit runner:
  `prek install` installs the git hook and is required once in a fresh clone
  before commits run hooks; `prek run --all-files` runs hooks manually. The hook
  config includes local Bun hooks (install, typecheck, format check, lint, test)
  and a system `lychee` link check (`lychee.toml` is offline-only, so `lychee`
  has no network dependency).
- `bun run fmt` writes formatting; prek uses `bun run fmt:check` so hooks do not
  silently rewrite files.
- **Editing docs or API docstrings**: see
  [`docs/zensical.md`](docs/zensical.md). Build and validate with
  `./scripts/docs.sh build --clean --strict` after `bun install` and
  `uv sync --locked --group dev`; TypeDoc generates the API reference during the
  docs build.

## References

- **When changing Pi extension hooks, prompt projection, or extension/session
  runtime lifecycle**: read Pi's host extension docs at
  `node_modules/@earendil-works/pi-coding-agent/docs/extensions.md`, hook
  chaining in `dist/core/extensions/runner.js`, and prompt rendering in
  `dist/core/system-prompt.js`.
- **When building or debugging live prompt capture**: see
  `../pi-read-system-prompt/read-system-prompt.ts` for the network-free
  session/capture harness pattern.
- **When editing the resolver, extension adapter, test harness, preview CLI, or
  examples**: read `docs/agent-notes.md` for failure modes and harness details.

## Package layout

- `src/index.ts`: public package interface re-exporting the snapshot contract
  and prompt session.
- `scripts/docs.sh`, `zensical.toml`, `typedoc.json`: documentation build
  staging, site configuration, and API reference generation.
- `src/prompt-snapshot.ts`, `src/prompt-session.ts`: resolver modules.
- `src/extension.ts`, `src/cli.ts`: Pi extension and preview CLI adapters.
- `tests/*.test.ts`: unit and integration tests.
- `examples/`: sample spec and snapshot fixture.
