# Return contract

The spec module at `<agent-dir>/programmatic-prompt.ts` default-exports a
function that receives a [prompt snapshot](prompt-snapshot.md) and returns the
authored prompt. The function may return a value or a promise.

## Spec results

| Spec result                                             | Result                                                         |
| ------------------------------------------------------- | -------------------------------------------------------------- |
| `string` (including `""`)                               | Used as the final system prompt.                               |
| `undefined` or `null`                                   | Pass through Pi's base prompt without forcing an override.     |
| Any other value                                         | Treated as an error: fallback prompt frozen and notified once. |
| Thrown error, non-function default export, missing spec | See error and missing-spec behavior below.                     |

## Missing spec

When `<agent-dir>/programmatic-prompt.ts` does not exist, the extension does not
return a `systemPrompt` override. Pi's normal prompt is used, and later turns
resolve the same missing-file state for that extension runtime.

## Errors

Each of these conditions is treated as a spec error:

- importing the module throws;
- the module has no default-exported function;
- calling the function throws or rejects;
- the function returns a value other than a string, `undefined`, or `null`.

On the first turn of an extension runtime, an error uses `snapshot.basePrompt`
as the fallback session prompt. Pi notifies the session once with the error and
a `/reload` hint. Later turns in that runtime reuse the frozen prompt without
repeating the notification or retrying the spec.

Error messages from the spec prefix the spec path unless the thrown message
already includes it. A wrong return type reports the received type.

## Prompt ownership

A returned string is the complete system prompt returned from Pi's
`before_agent_start` hook. Extensions loaded after this one can still override
the result. See the
[prompt lifecycle explanation](../explanation/prompt-lifecycle.md) for why the
session prompt is fixed across turns.
