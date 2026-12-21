# pi-programmatic-prompt

Pi package whose extension lets `<agent-dir>/programmatic-prompt.ts` author the session's system prompt. See `README.md` for usage, `GLOSSARY.md` for domain terms, and `docs/adr/0001-runtime-fixed-prompt-at-extension-layer.md` for the core design decision.

## Tooling

Use Bun 1.5+ for dependencies, scripts, and tests:

```sh
bun install
bun test
bun run check   # native bun check typechecker against tsconfig.json
bun run fmt     # bun fmt (writes)
bun run fmt:check
bun run lint
```

- `tsconfig.json` extends both `@tsconfig/bun` and `@tsconfig/strictest`, so strict flags such as `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are on.
- `bun check` is Bun's native TypeScript typechecker, not Biome or `tsc`. Pass `--no-script` when invoking it directly if the package `check` script would recurse; the package script already passes `-p tsconfig.json`.
- `bun fmt` and `bun lint` are Bun's native formatter and linter.
- `bun check` fails with TS18003 when the project has no TypeScript inputs; keep at least `extension.ts` in the tsconfig include set.
- prek is the pre-commit runner: `prek run --all-files` runs hooks; `prek install` installs the git hook. The hook config includes local Bun hooks (install, typecheck, format check, lint, test) and a system `lychee` link check (`lychee.toml` is offline-only, so `lychee` has no network dependency).
- `bun run fmt` writes formatting; prek uses `bun run fmt:check` so hooks do not silently rewrite files.

## References

- **When changing extension hooks, prompt projection, or session lifecycle**: read Pi's host extension docs at `node_modules/@earendil-works/pi-coding-agent/docs/extensions.md`, hook chaining in `dist/core/extensions/runner.js`, and prompt rendering in `dist/core/system-prompt.js`.
- **When building or debugging live prompt capture**: see `../pi-read-system-prompt/read-system-prompt.ts` for the network-free session/capture harness pattern.

## Implementation notes

- Bun caches dynamic `import()` results by URL. `prompt-session.ts` appends a unique query string so a fresh extension runtime re-imports an edited `programmatic-prompt.ts` after `/reload` or session replacement.
- `bun:test` in Bun 1.5 exposes `afterAll`, not `after`; use `afterAll` for temp-directory cleanup.
- The extension reads the spec path from `getAgentDir()`, which honors the `PI_CODING_AGENT_DIR` environment variable. The integration test harness sets that variable to a temp agent dir and installs a wrapper extension under `<agentDir>/extensions/` so Pi discovers it like a real package.
- The integration harness captures the effective prompt by aborting the agent in `agent_start`; no provider request or network access is needed. Binding a fake `ExtensionUIContext` with `session.bindExtensions()` lets tests observe error notifications.
- Pi reconstructs extensions/resources on `/reload` and on resume/new session runtimes, so the extension's in-memory prompt cache is naturally scoped to one runtime.
- The offline preview CLI is `cli.ts` (package bin `programmatic-prompt`). It accepts only `preview <snapshot.json>` and derives the spec path from `snapshot.agentDir`; it validates snapshots with `parsePromptSnapshot()` and prints spec errors to stderr while still emitting the fallback prompt on stdout.
- Strictest typechecking catches unannotated parameters in example specs too, because `examples/*.ts` are included in the root tsconfig; keep examples type-correct or exclude them deliberately.
