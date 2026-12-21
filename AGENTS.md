# pi-programmatic-prompt

Pi package whose extension lets `<agent-dir>/programmatic-prompt.ts` author the session's system prompt. See `README.md` for usage and `docs/` for design records.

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
- `bun check` fails with TS18003 when the project has no TypeScript inputs, so the scaffold ships a minimal `extension.ts` entry.
- prek is the pre-commit runner: `prek run --all-files` runs hooks; `prek install` installs the git hook. The hook config includes local Bun hooks and a system `lychee` link check (`lychee.toml` is offline-only).

## Implementation notes

- Bun caches dynamic `import()` results by URL. `prompt-session.ts` appends a unique query string so a fresh extension runtime re-imports an edited `programmatic-prompt.ts` after `/reload` or session replacement.
- `bun:test` in Bun 1.5 exposes `afterAll`, not `after`; use `afterAll` for temp-directory cleanup.
