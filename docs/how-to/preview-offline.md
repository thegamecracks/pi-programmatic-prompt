# Preview a spec offline

Run a prompt spec against a saved snapshot fixture without starting a Pi session
or making a network request.

## Preview with the repository CLI

From the repository root, run:

```sh
bun src/cli.ts preview examples/snapshot.json
```

The CLI reads and validates the fixture, resolves the spec at
`<snapshot.agentDir>/programmatic-prompt.ts`, and prints the resulting prompt to
stdout. To save a real snapshot from the live prompt layers instead of writing a
fixture by hand, see
[Capture a snapshot fixture](capture-and-check-live-prompt.md#capture-a-snapshot-fixture).

## Preview your own spec

Save a snapshot fixture whose `agentDir` points at the directory containing your
`programmatic-prompt.ts`. The CLI uses `agentDir` as given, so prefer an
absolute path over `~` or a relative path.

Start from `examples/snapshot.json` and change `agentDir` to your agent
directory. Keep `basePrompt` and `options` to test against that fixture's
prompt, or replace them with a captured snapshot if you need your real session
shape.

Then run:

```sh
bun src/cli.ts preview path/to/your-snapshot.json
```

The CLI imports the spec in a fresh Bun process, so edits to the spec and any
helper modules are picked up on every run. See
[Use async specs and helper modules](use-async-specs-and-helpers.md).

## Handle spec errors

A failing spec still prints the fallback base prompt to stdout. The error goes
to stderr and the command exits nonzero:

```sh
bun src/cli.ts preview examples/snapshot.json >prompt.txt
```

Fix the spec and run the command again. Validation errors from a malformed
fixture print only to stderr and also exit nonzero. For live Pi failures, see
[Troubleshoot a prompt spec in Pi](troubleshoot-live-spec.md).

For the full argument and exit behaviour, see the
[preview CLI reference](../reference/cli.md). For the fields in a fixture, see
the [prompt snapshot reference](../reference/prompt-snapshot.md).
