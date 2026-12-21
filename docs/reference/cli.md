# Preview CLI

`src/cli.ts` is the offline preview CLI. The package exposes it as the
`programmatic-prompt` bin.

## Usage

```text
programmatic-prompt preview <snapshot.json>
```

Run it from the repository with Bun:

```sh
bun src/cli.ts preview examples/snapshot.json
```

## Arguments

**`preview`**: Required command. No other command is accepted.

**`<snapshot.json>`**: Path to a snapshot fixture. The CLI resolves it against
the current working directory. It must contain one positional argument.

**`-h`, `--help`**: Print usage to stdout and exit 0. Help takes precedence over
other arguments.

Unknown options, missing commands, unknown commands, missing snapshot paths, and
extra positional arguments print an error and usage to stderr and exit 1.

## Behavior

1. Read and parse the fixture as JSON.
2. Validate it with `parsePromptSnapshot()`, which rejects unknown properties
   and invalid field shapes or enum values.
3. Create a one-use `PromptSession` and resolve the spec at
   `<snapshot.agentDir>/programmatic-prompt.ts`.
4. Write the resolved prompt, or `snapshot.basePrompt` when the prompt passes
   through, to stdout followed by a newline.

The CLI runs the spec once and prints the same prompt regardless of turn count.
It does not start Pi or access the network.

## Exit status and streams

| Outcome                                        | stdout               | stderr          | Exit code |
| ---------------------------------------------- | -------------------- | --------------- | --------- |
| Successful preview                             | Resolved prompt      | Empty           | 0         |
| Help requested                                 | Usage text           | Empty           | 0         |
| Spec error (invalid export, throw, bad return) | Fallback base prompt | Error message   | 1         |
| Invalid arguments                              | Empty                | Error and usage | 1         |
| Invalid fixture or unreadable file             | Empty                | Error message   | 1         |

Spec errors still print the fallback prompt to stdout so you can inspect what Pi
would use.
