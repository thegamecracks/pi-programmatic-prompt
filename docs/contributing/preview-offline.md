# Preview a spec offline

Run a prompt spec against a saved snapshot fixture without starting a Pi session
or making a network request.

## Preview with the repository CLI

Start from the [example snapshot fixture](../examples/snapshot.md) and
[example prompt spec](../examples/programmatic-prompt.md). Save the spec as
`programmatic-prompt.ts` and the snapshot as a JSON file whose `agentDir` points
at the spec's directory, then run from the repository root:

```sh
bun src/cli.ts preview path/to/snapshot.json
```

The CLI reads and validates the fixture, resolves the spec at
`<snapshot.agentDir>/programmatic-prompt.ts`, and prints the resulting prompt to
stdout. To save a real snapshot from the live prompt layers instead of writing a
fixture by hand, see
[Capture a snapshot fixture](cli.md#capture-a-snapshot-fixture).

## Preview your own spec

Save a snapshot fixture whose `agentDir` points at the directory containing your
`programmatic-prompt.ts`. The CLI uses `agentDir` as given, so prefer an
absolute path over `~` or a relative path.

Start from the [example snapshot fixture](../examples/snapshot.md) and change
`agentDir` to your agent directory. Keep `basePrompt` and `options` to test
against that fixture's prompt, or replace them with a captured snapshot if you
need your real session shape.

Then run:

```sh
bun src/cli.ts preview path/to/your-snapshot.json
```

The CLI imports the spec in a fresh process, so edits to the spec and any helper
modules are picked up on every run. See
[Use async specs and helper modules](../how-to/use-async-specs-and-helpers.md).

## Handle spec errors

A failing spec still prints the fallback base prompt to stdout. The error goes
to stderr and the command exits nonzero:

```sh
bun src/cli.ts preview path/to/your-snapshot.json >prompt.txt
```

Fix the spec and run the command again. Validation errors from a malformed
fixture print only to stderr and also exit nonzero.

## Troubleshoot offline previews

### Offline preview succeeds but Pi still uses the old prompt

A fixture only proves what the spec returns for that fixture's `basePrompt` and
`options`; it does not show what the live session provides. Check the extension,
spec path, extension order, and helper-cache items in
[Troubleshoot a prompt spec in Pi](../how-to/troubleshoot-live-spec.md). If the
spec reads snapshot fields, make sure the fixture's `basePrompt` and `options`
match the live session you are comparing against.

### A fixture fails offline

- `Invalid prompt snapshot:` on stderr with exit code 1 and nothing on stdout
  means the fixture is malformed: a missing field, wrong type, invalid enum, or
  unknown property. See the
  [prompt snapshot reference](../reference/prompt-snapshot.md).
- An error on stderr together with the fallback base prompt on stdout and exit
  code 1 means the fixture is valid but the spec failed. Fix the spec as you
  would for a live session; see the
  [prompt CLI reference](cli.md#behaviour-and-exit-status).
- The fixture `agentDir` is used as given. Prefer an absolute path over `~` or a
  relative path so the CLI runs the spec you expect.

For the full argument and exit behaviour, see the
[prompt CLI reference](cli.md). For the fields in a fixture, see the
[prompt snapshot reference](../reference/prompt-snapshot.md).
