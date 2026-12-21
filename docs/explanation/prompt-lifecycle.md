# Prompt lifecycle

A programmatic prompt is fixed for the lifetime of one extension runtime. It is
resolved on the first `before_agent_start` call from a snapshot, then reused
across the remaining turns of that runtime.

## Extension runtimes and reloads

Pi creates an extension runtime when it starts and reconstructs extensions and
resources when you run `/reload`, start a `/new` session, `/resume` a session,
or `/fork` a session. Each runtime gets its own extension instance, so each gets
its own prompt cache. This is why editing `programmatic-prompt.ts` or context
files requires `/reload`: a changed file on disk does not affect a runtime that
already resolved its prompt.

The resolver also busts Bun's dynamic import cache on every spec import, so a
new runtime reads the edited file rather than a module cached by URL from the
previous runtime. The session cache owns the once-per-runtime error delivery, so
only the first resolution returns a failure diagnostic to the extension adapter,
which forwards it to Pi's user notification once.

## Why the prompt is authored at the extension layer

Pi's `before_agent_start` hook receives the chained system prompt from earlier
handlers through `event.systemPrompt`. Returning `{ systemPrompt }` replaces the
prompt as the provider's leading system message and makes the result visible to
`ctx.getSystemPrompt()`. Rewriting the provider payload instead would hide the
change from `ctx.getSystemPrompt()` and require maintaining a second surface.

The extension captures `event.systemPrompt` and `event.systemPromptOptions` into
a frozen snapshot and treats the spec as the final prompt author. Extensions
loaded after it still have the normal hook chain and can override the result.
See the
[architecture decision](../adr/0001-runtime-fixed-prompt-at-extension-layer.md)
for the alternatives that were rejected.

## Why the prompt stays fixed between turns

Prompt caches key on the prefix of the request, including the leading system
prompt. Re-evaluating the spec on every turn would let a changing snapshot or a
non-deterministic spec change that prefix mid-session and invalidate the cache.
Fixing the prompt for the runtime keeps the leading prompt byte-stable across
turns.

A missing spec is inert: the extension returns no override and Pi's normal
prompt is used. When a spec fails to load, throws, or returns a value outside
the [return contract](../reference/return-contract.md), the extension falls back
to the base prompt captured on the first turn and freezes that fallback for the
rest of the runtime. It notifies once with the error and a `/reload` hint
instead of retrying on every turn. Fixing the spec and running `/reload` creates
a fresh runtime and resolves the spec again.

## How this relates to the snapshot

The [prompt snapshot](../reference/prompt-snapshot.md) is a point-in-time copy,
not a live view of Pi's state. A spec that reads `snapshot.options.skills` or
`snapshot.options.contextFiles` sees the values present when the runtime first
resolved its prompt. If those inputs change in the session, a new extension
runtime is needed before a spec can observe them.
