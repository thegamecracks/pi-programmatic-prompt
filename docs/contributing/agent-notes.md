# Agent implementation notes

Reference notes for agents editing `src/prompt-snapshot.ts`,
`src/prompt-session.ts`, `src/extension.ts`, `src/extension-commands.ts`,
`src/capture.ts`, `src/live-session.ts`, `src/cli.ts`, their tests, or
`docs/examples/`. Load these when changing the resolver, extension adapter,
slash command, live session harness, CLI, test harness, or example specs.

- JavaScript runtimes cache dynamic `import()` results by URL, and Pi's jiti
  extension loader caches transformed modules by file path while ignoring URL
  query strings. `prompt-session.ts` copies the spec to a unique sibling
  filename before importing it so every `resolvePromptSpec()` call re-evaluates
  an edited `programmatic-prompt.ts` while relative imports still resolve from
  the same directory. `PromptSession` caches the first result for the extension
  runtime; `check`, `echo`, the build preview tool, and CLI `preview` call the
  stateless resolver directly.
- `bun:test` in Bun 1.5 exposes `afterAll`, not `after`; use `afterAll` for
  temp-directory cleanup.
- The extension reads the spec path from `getAgentDir()`, which honours
  `PI_CODING_AGENT_DIR`. The integration test harness sets that variable to a
  temp agent dir and installs a wrapper extension under `<agentDir>/extensions/`
  so Pi discovers it like a real package.
- The integration harness captures the effective prompt by aborting the agent in
  `agent_start`, so no provider request or network access is needed. Bind a fake
  `ExtensionUIContext` with `session.bindExtensions()` to let tests observe
  error notifications.
- Pi reconstructs extensions and resources on `/reload` and on resume/new
  session runtimes, so the extension's in-memory prompt cache is scoped to one
  runtime naturally.
- `src/cli.ts` (package bin `programmatic-prompt`) accepts `preview`, `check`,
  and `capture`. Keep the live-session import lazy inside `check`/`capture` so
  `preview` still runs when the Pi runtime peer dependency is absent. Pi package
  installs do not add package bins to `PATH`; contributors run `bun src/cli.ts`
  from a checkout.
- `src/live-session.ts` owns the in-memory Pi session shared by CLI `check` and
  `capture`. It loads normal resources, sets `PI_CODING_AGENT_DIR` to the
  resolved `--agent-dir`, binds a fake UI context to collect programmatic-prompt
  notifications, and intercepts `fetch` so no provider request goes out.
- The CLI provider layer is captured by an inline extension loaded after
  discovered extensions, so its `before_provider_request` handler sees the final
  payload. Do not replace `session.agent.streamFunction` without preserving
  `streamOptions`, because that carries `onPayload`.
- `src/capture.ts` owns the internal `PI_PROGRAMMATIC_PROMPT_CAPTURE_PATH`
  handoff. The extension writes the raw snapshot before resolving the spec, so
  `capture` still works for missing or broken specs. The CLI validates the file
  with `parsePromptSnapshot()` before writing the requested output.
- `src/extension-commands.ts` registers `/programmatic-prompt` and its argument
  completions. The `check` and `echo` subcommands call `previewPrompt()` from
  `src/prompt-preview.ts` and never touch `PromptSession`, so they preview the
  latest file without applying it. `echo` only appends the collapsed preview to
  the transcript. `build` validates local docs, activates
  `show_programmatic_prompt` from `src/build-tool.ts`, and sends the local-docs
  workflow kickoff from `src/build-prompt.ts`. The extension keeps the latest
  pre-spec snapshot and the active session prompt for comparison through
  `src/extension-runtime.ts`. The tool is registered only after `build` succeeds
  (or at startup when the named extension factory receives
  `{ activateBuildTool: true }` for Harbor evals); it remains session-scoped and
  disappears on `/new`, `/reload`, or exit. Slash `capture` is intentionally
  absent.
- `docs/how-to/capture-and-check-live-prompt.md` is the user-facing guide for
  the slash commands; `docs/contributing/cli.md` covers the contributor CLI.
  When adding a docs page, update `scripts/docs.sh`, `zensical.toml` nav, and
  the llmstxt sections.
- `src/index.ts` is the public package interface: it re-exports the
  `PromptSnapshot` contract, `PromptSession`, and `resolvePromptSpec`.
  `src/extension.ts` and `src/cli.ts` are adapters over that interface.
- `src/prompt-snapshot.ts` owns the `PromptSnapshot` contract, clone/deep
  freeze, and strict validation for preview fixtures. `src/prompt-session.ts`
  trusts its frozen snapshot.
- `src/prompt-session.ts` owns the `programmatic-prompt.ts` filename convention:
  it derives the spec path from `snapshot.agentDir`, and fallback errors include
  that path. `resolvePromptSpec()` is the stateless seam; `PromptSession` adds
  once-per-runtime caching and once-only error delivery. An absent `prompt`
  means pass through Pi's base prompt.
- `src/extension-runtime.ts` also listens to `context_with_system` and rewrites
  the leading system message in place to the fixed override prompt, clearing
  later system patches and preserving the current tool declarations. This keeps
  shallow transcript snapshots taken by extensions like
  [pi-cached-compaction](https://github.com/nicobailon/pi-cached-compaction)
  aligned with Pi's forced-prompt projection. Mutate message objects in place
  rather than replacing the array so observers loaded earlier see the change. Pi
  applies a `before_agent_start` `systemPrompt` override as `forceSystemPrompt`
  after `context_with_system` handlers run: see
  `_installAgentForcedPromptProjection` in
  `node_modules/@earendil-works/pi-coding-agent/dist/core/agent-session.js` and
  `emitContext` in
  `node_modules/@earendil-works/pi-coding-agent/dist/core/extensions/runner.js`.
- The example spec lives as a fenced code block in
  `docs/examples/programmatic-prompt.md`, and the CLI test reads the snapshot
  fixture from `tests/fixtures/snapshot.json`. Keep both valid when editing the
  example.
