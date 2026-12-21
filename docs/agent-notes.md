# Agent implementation notes

Reference notes for agents editing `prompt-snapshot.ts`, `prompt-session.ts`,
`extension.ts`, `cli.ts`, their tests, or `examples/`. Load these when changing
the resolver, extension adapter, test harness, preview CLI, or example specs.

- Bun caches dynamic `import()` results by URL. `prompt-session.ts` appends a
  unique query string so a fresh extension runtime re-imports an edited
  `programmatic-prompt.ts` after `/reload` or session replacement.
- `bun:test` in Bun 1.5 exposes `afterAll`, not `after`; use `afterAll` for
  temp-directory cleanup.
- The extension reads the spec path from `getAgentDir()`, which honors the
  `PI_CODING_AGENT_DIR` environment variable. The integration test harness sets
  that variable to a temp agent dir and installs a wrapper extension under
  `<agentDir>/extensions/` so Pi discovers it like a real package.
- The integration harness captures the effective prompt by aborting the agent in
  `agent_start`; no provider request or network access is needed. Binding a fake
  `ExtensionUIContext` with `session.bindExtensions()` lets tests observe error
  notifications.
- Pi reconstructs extensions/resources on `/reload` and on resume/new session
  runtimes, so the extension's in-memory prompt cache is naturally scoped to one
  runtime.
- The offline preview CLI is `cli.ts` (package bin `programmatic-prompt`). It
  accepts only `preview <snapshot.json>`; it validates snapshots with
  `parsePromptSnapshot()` and prints spec errors to stderr while still emitting
  the fallback prompt on stdout.
- `prompt-snapshot.ts` owns the `PromptSnapshot` contract, clone/deep freeze,
  and strict validation for preview fixtures. `prompt-session.ts` trusts its
  frozen snapshot.
- `prompt-session.ts` owns the `programmatic-prompt.ts` filename convention: it
  derives the spec path from the first snapshot's `agentDir`, and fallback
  errors include that path. Both the extension adapter and preview CLI pass only
  a snapshot to `PromptSession`. The session also owns the once-per-runtime
  error delivery: only the first `resolveSessionPrompt` call returns `error`,
  and an absent `prompt` means pass through Pi's base prompt.
- Strictest typechecking catches unannotated parameters in example specs too,
  because `examples/*.ts` are included in the root tsconfig; keep examples
  type-correct or exclude them deliberately.
