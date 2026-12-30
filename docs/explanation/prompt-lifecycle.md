# Prompt lifecycle

A programmatic prompt is fixed for the lifetime of one extension runtime. It is
resolved from a snapshot on the first `before_agent_start` call, then reused for
the remaining turns of that runtime.

```mermaid
sequenceDiagram
  autonumber
  participant Pi as Pi runtime
  participant Ext as Prompt extension
  participant Runtime as Extension runtime
  participant Spec as Prompt spec
  participant Provider

  Note over Pi,Provider: Extension runtime 1

  Pi->>Ext: before_agent_start (first turn)
  Ext->>Ext: Capture prompt snapshot
  Ext->>Runtime: resolveSessionPrompt(snapshot)
  Runtime->>Spec: Import and call default export
  Spec-->>Runtime: Authored prompt
  Runtime-->>Ext: Prompt resolution
  Ext-->>Pi: systemPrompt
  Pi->>Provider: Session prompt

  loop Later turns in the same runtime
    Pi->>Ext: before_agent_start
    Ext->>Runtime: resolveSessionPrompt(snapshot)
    Runtime-->>Ext: Fixed session prompt
    Ext-->>Pi: systemPrompt
    Pi->>Provider: Same session prompt
  end

  Note over Pi,Provider: /reload or session replacement starts extension runtime 2
```

## Extension runtimes and reloads

Pi creates an extension runtime when it starts and reconstructs extensions and
resources when you run `/reload`, start a `/new` session, or `/resume` or
`/fork` a session. Each runtime gets its own extension instance and its own
prompt cache. That is why editing `programmatic-prompt.ts` or context files
requires `/reload`: a changed file on disk does not reach a runtime that already
resolved its prompt.

Reloading changes the session's system prompt, which invalidates the provider's
prefix cache. The same applies to other Pi-native prompt inputs such as
`SYSTEM.md`. The runtime-scoped cache only keeps the prompt byte-stable between
turns without a reload.

The resolver also busts the runtime's module cache on every spec import by
copying the spec to a unique sibling filename and importing that copy, so a new
runtime reads the edited file even when Pi's jiti extension loader caches
transformed modules by file path and ignores URL query strings. The session
cache owns the once-per-runtime error delivery: only the first resolution
returns a failure diagnostic to the extension adapter, which forwards it to Pi's
user notification once.

`/programmatic-prompt check`, `/programmatic-prompt echo`, and the
`show_programmatic_prompt` tool registered by `/programmatic-prompt build` use a
separate stateless resolution, so they preview the latest spec file without
changing the fixed session prompt. Run `/reload` when you want Pi to use the
preview.

## How specs and helper modules are loaded

Each runtime evaluates the spec with a fresh import from a uniquely named copy
of `programmatic-prompt.ts` in the same directory, which bypasses module caches
for the spec file while keeping its relative imports resolving from the same
directory. The default export is awaited, so a spec can return a string directly
or a promise of one.

The runtime still caches the spec's imports under their own URLs. Editing a
relative helper module therefore does not change the next runtime's prompt after
`/reload`; restarting the Pi process clears the cache. This is tracked in
[issue #2](https://github.com/thegamecracks/pi-programmatic-prompt/issues/2),
and
[Use async specs and helper modules](../how-to/use-async-specs-and-helpers.md)
shows the workflow.

## Why the prompt is authored at the extension layer

Pi's `before_agent_start` hook receives the chained system prompt from earlier
handlers through `event.systemPrompt`. Returning `{ systemPrompt }` replaces the
prompt as the provider's leading system message and makes the result visible to
`ctx.getSystemPrompt()`. Rewriting the provider payload instead would hide the
change from `ctx.getSystemPrompt()` and require a second surface to maintain.

The extension captures `event.systemPrompt` and `event.systemPromptOptions` into
a frozen snapshot and treats the spec as the final prompt author. Extensions
loaded after it still have the normal hook chain and can override the result. On
every request, the extension also mirrors the fixed prompt into the leading
system message of `context_with_system`. That keeps request-time transcript
observers, such as
[pi-cached-compaction](https://github.com/nicobailon/pi-cached-compaction),
rebuilding requests from the same system prompt that Pi sends to the provider
instead of the structured base prompt. See the
[architecture decision](../adr/0001-runtime-fixed-prompt-at-extension-layer.md)
for the alternatives that were rejected.

## Why the prompt stays fixed between turns

Prompt caches key on the request prefix, including the leading system prompt.
Re-evaluating the spec on every turn would let a changing snapshot or a
non-deterministic spec change that prefix mid-session and invalidate the cache.
Fixing the prompt for the runtime keeps the leading prompt byte-stable across
turns.

A missing spec is inert: the extension returns no override and Pi uses its
normal prompt. When a spec fails to load, throws, or returns a value outside the
[return contract](../reference/return-contract.md), the extension falls back to
the base prompt captured on the first turn and freezes that fallback for the
rest of the runtime. It notifies once with the error and a `/reload` hint
instead of retrying every turn. Fix the spec and run `/reload` to create a fresh
runtime that resolves the spec again.

## How this relates to the snapshot

The [prompt snapshot](../reference/prompt-snapshot.md) is a point-in-time copy,
not a live view of Pi's state. A spec that reads `snapshot.options.skills` or
`snapshot.options.contextFiles` sees the values present when the runtime first
resolved its prompt. If those inputs change during the session, you need a new
extension runtime before a spec can see it.
