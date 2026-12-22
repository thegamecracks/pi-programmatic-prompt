# Return contract

The spec module at `<agent-dir>/programmatic-prompt.ts` default-exports a
function that receives a [prompt snapshot](prompt-snapshot.md) and returns the
authored prompt, either directly or as a promise. The extension awaits the
result before fixing the session prompt. For runnable examples of async specs
and helper modules, see
[Use async specs and helper modules](../how-to/use-async-specs-and-helpers.md).

## Spec results

| Spec result                                             | Result                                                         |
| ------------------------------------------------------- | -------------------------------------------------------------- |
| `string` (including `""`)                               | Used as the final system prompt.                               |
| `undefined` or `null`                                   | Pass through Pi's base prompt without forcing an override.     |
| Any other value                                         | Treated as an error: fallback prompt frozen and notified once. |
| Thrown error, non-function default export, missing spec | See error and missing-spec behaviour below.                    |

The first resolution checks the spec file, imports it, calls its default export,
and classifies the result:

```mermaid
flowchart TD
  Start["Resolve prompt spec on first turn"] --> Exists{"Spec file exists?"}
  Exists -->|"No"| Missing["No systemPrompt override; Pi uses its normal prompt"]
  Exists -->|"Yes"| Import{"Import succeeds?"}
  Import -->|"No"| Error
  Import -->|"Yes"| Export{"Has default-exported function?"}
  Export -->|"No"| Error
  Export -->|"Yes"| Call{"Calling throws or rejects?"}
  Call -->|"Yes"| Error
  Call -->|"No"| Result{"Return value?"}
  Result -->|"string (including empty)"| Authored["Used as the final system prompt"]
  Result -->|"undefined or null"| Pass["Pass through Pi's base prompt without forcing an override"]
  Result -->|"any other value"| Error
  Error["Spec error: use base prompt fallback, freeze it for the runtime, and notify once"]
```

## Missing spec

When `<agent-dir>/programmatic-prompt.ts` does not exist, the extension returns
no `systemPrompt` override. Pi uses its normal prompt, and later turns see the
same missing-file state for that extension runtime.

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

Spec error messages start with the spec path unless the thrown message already
includes it. A wrong return type reports the type it received. For live symptoms
and recovery steps, see
[Troubleshoot a prompt spec in Pi](../how-to/troubleshoot-live-spec.md).

## Prompt ownership

A returned string is the complete system prompt returned from Pi's
`before_agent_start` hook. Extensions loaded after this one can still override
the result. See the
[prompt lifecycle explanation](../explanation/prompt-lifecycle.md) for why the
session prompt is fixed across turns.
