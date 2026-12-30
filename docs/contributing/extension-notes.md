# Extension notes

Reference notes for agents editing `src/extension.ts`,
`src/extension-runtime.ts`, `src/extension-commands.ts`, `src/build-prompt.ts`,
`src/build-tool.ts`, or their tests. Load these when changing the extension
adapter, slash command, build workflow or tool, per-runtime state, or
integration test harness.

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
  absent. `docs/how-to/capture-and-check-live-prompt.md` is the user-facing
  guide for the slash commands.
- `src/extension-runtime.ts` also listens to `context_with_system` and rewrites
  the leading system message in place to the fixed override prompt, clearing
  later system patches and preserving the current tool declarations. This keeps
  shallow transcript snapshots taken by extensions like
  [pi-cached-compaction](https://github.com/nicobailon/pi-cached-compaction)
  aligned with Pi's forced-prompt projection. Mutate message objects in place
  rather than replacing the array so observers loaded earlier see the change.
  See [`pi-host-internals.md`](pi-host-internals.md) for the host projection
  handlers this matches.
