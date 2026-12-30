# Prompt core notes

Reference notes for agents editing `src/prompt-snapshot.ts`,
`src/prompt-session.ts`, `src/prompt-preview.ts`, `src/index.ts`, or their
tests. Load these when changing the snapshot contract, resolver, preview
classification, or public package interface.

- JavaScript runtimes cache dynamic `import()` results by URL, and Pi's jiti
  extension loader caches transformed modules by file path while ignoring URL
  query strings. `prompt-session.ts` copies the spec to a unique sibling
  filename before importing it so every `resolvePromptSpec()` call re-evaluates
  an edited `programmatic-prompt.ts` while relative imports still resolve from
  the same directory. `PromptSession` caches the first result for the extension
  runtime; `check`, `echo`, the build preview tool, and CLI `preview` call the
  stateless resolver directly.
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
