# Troubleshoot a prompt spec in Pi

Use these checks when a live Pi session does not use the prompt you expect. For
fixture and CLI failures, see [Preview a spec offline](preview-offline.md).

## The prompt did not change

- Confirm the package is installed and active. See
  [Install the package in Pi](install-in-pi.md).
- Run `/programmatic-prompt check` to preview the latest spec file. If it
  differs from the active session prompt, run `/reload` to apply it. Use
  `/programmatic-prompt echo` to send the preview to the agent. See
  [Check a prompt spec live](capture-and-check-live-prompt.md).
- Confirm the spec exists at `<agent-dir>/programmatic-prompt.ts`. If you set
  `PI_CODING_AGENT_DIR`, use that agent directory. A missing spec is silent: the
  extension returns no override and Pi uses its normal prompt.
- Confirm the spec returns a string. `undefined` and `null` pass through Pi's
  base prompt without an override.
- Check whether another extension loaded after this one overrides the result.
  The [return contract](../reference/return-contract.md#prompt-ownership)
  explains who owns the final prompt.

## Pi reported a spec error

On the first turn of a runtime, a failing spec makes Pi notify you with
`programmatic-prompt failed: ... Fix the spec and run /reload.` The message
usually starts with the spec path. Common causes:

- the module throws while importing, including a bad import path;
- the module has no default-exported function;
- the spec throws or returns a rejected promise;
- the spec returns a value other than a string, `undefined`, or `null`;
- the spec tries to mutate the frozen snapshot.

Fix the spec and run `/reload`. The notification appears only once per extension
runtime; later turns silently reuse the frozen fallback base prompt, so asking
another question will not show the error again. See the
[return contract](../reference/return-contract.md#errors) for the exact rules.

## The old prompt persists after `/reload`

- Check that you edited the spec path Pi uses.
- `/reload` re-evaluates `programmatic-prompt.ts`, but not imported helper
  modules. Restart Pi after editing a helper until
  [issue #2](https://github.com/thegamecracks/pi-programmatic-prompt/issues/2)
  is fixed. See
  [Use async specs and helper modules](use-async-specs-and-helpers.md).
- If you changed context files, skills, or tools and expected them to affect the
  spec, remember that the snapshot is captured on the first turn of the runtime.
  Run `/reload` after changing those inputs. See the
  [prompt lifecycle explanation](../explanation/prompt-lifecycle.md).
- `/new`, `/resume`, and `/fork` create a new extension runtime, but they run in
  the same Pi process, so cached helper modules remain stale there too.

## Offline preview succeeds but Pi still uses the old prompt

A fixture only proves what the spec returns for that fixture's `basePrompt` and
`options`; it does not show what the live session provides. Check the same
extension, spec-path, extension-order, and helper-cache items above. If the spec
reads snapshot fields, make sure the fixture's `basePrompt` and `options` match
the live session you are comparing against.

## A fixture fails offline

- `Invalid prompt snapshot:` on stderr with exit code 1 and nothing on stdout
  means the fixture is malformed: a missing field, wrong type, invalid enum, or
  unknown property. See the
  [prompt snapshot reference](../reference/prompt-snapshot.md).
- An error on stderr together with the fallback base prompt on stdout and exit
  code 1 means the fixture is valid but the spec failed. Fix the spec as you
  would for a live session; see the
  [preview CLI reference](../reference/cli.md#behaviour-and-exit-status).
- The fixture `agentDir` is used as given. Prefer an absolute path over `~` or a
  relative path so the CLI runs the spec you expect.
