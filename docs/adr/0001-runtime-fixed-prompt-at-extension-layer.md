# Evaluate the prompt spec once per extension runtime at the extension layer

`programmatic-prompt.ts` authors the full system prompt through
`before_agent_start` as a pure function of a frozen plain-data **prompt
snapshot** and returns a string. The result — including the **base prompt**
fallback on error — is cached for the lifetime of one extension runtime and
refreshed only when Pi's native `/reload`, new, resume, or fork lifecycle
reconstructs extensions and resources, rather than by a custom reload command or
per-turn re-evaluation. This keeps the provider's leading system prompt
byte-stable across turns for prefix caching while matching how Pi already
reloads context files and extensions; returning a full prompt at the extension
layer was preferred over provider-payload rewriting, which would diverge from
`ctx.getSystemPrompt()` and require a second surface to maintain.

## Considered Options

- **Provider-layer rewrite**: rejected because extension `before_agent_start`
  reaches every provider as the leading system prompt, and provider rewrites
  would not be visible to `ctx.getSystemPrompt()`.
- **Custom `/programmatic-prompt reload` command and handrolled session cache**:
  rejected because Pi's `/reload` and session replacement already rebuild
  extension runtimes and resources; a custom command would duplicate that
  lifecycle.
- **Re-evaluate the spec every turn**: rejected because changing snapshots or
  non-deterministic specs would change the leading prompt mid-session and
  invalidate prefix caches.
