# Preview a spec offline

Run a prompt spec against a saved snapshot fixture without starting a Pi session
or making a network request.

## Preview with the repository CLI

From the repository root, run:

```sh
bun src/cli.ts preview examples/snapshot.json
```

The CLI reads the fixture, validates it, resolves the spec at
`<snapshot.agentDir>/programmatic-prompt.ts`, and prints the resulting prompt to
stdout.

## Preview your own spec

Save a snapshot fixture whose `agentDir` points at the directory containing your
`programmatic-prompt.ts`. The `agentDir` value must be a path the CLI can use as
given, so prefer an absolute path over `~` or a relative path.

You can start from `examples/snapshot.json` and change `agentDir` to your agent
directory. Keep `basePrompt` and `options` if you want to test against that
fixture's prompt; replace them with a captured snapshot if you need your real
session shape.

Then run:

```sh
bun src/cli.ts preview path/to/your-snapshot.json
```

## Handle spec errors

A failing spec still prints the fallback base prompt to stdout. The error goes
to stderr and the command exits nonzero:

```sh
bun src/cli.ts preview examples/snapshot.json >prompt.txt
```

Fix the spec and run the command again. Validation errors from a malformed
fixture print only to stderr and also exit nonzero.

For the complete argument and exit behavior, see the
[preview CLI reference](../reference/cli.md). For the fields in a fixture, see
the [prompt snapshot reference](../reference/prompt-snapshot.md).
