# Prompt CLI

`src/cli.ts` is the prompt CLI. The package exposes it as the
`programmatic-prompt` bin, but Pi package installs do **not** put that bin on
`PATH`. Contributors should run it from a checkout with Bun:

```sh
bun src/cli.ts <command> [options]
```

It has three commands: `preview`, `check`, and `capture`.

## Usage

```text
programmatic-prompt preview <snapshot.json>
programmatic-prompt check [extension|provider|both] [options]
programmatic-prompt capture <snapshot.json> [options]
```

## Commands

**`preview <snapshot.json>`**: Read a saved fixture, validate it with
`parsePromptSnapshot()`, resolve the latest spec at
`<snapshot.agentDir>/programmatic-prompt.ts`, and print the prompt. This command
does not start Pi or use the network.

**`check [extension|provider|both]`**: Build an in-memory Pi session, load the
normal resources and extensions, intercept the provider transport, and print the
selected prompt layers. The default is `both`.

- `extension`: the prompt exposed through `ctx.getSystemPrompt()`, after
  `before_agent_start` changes and forced prompts.
- `provider`: the system prompt extracted from the final provider payload, after
  `context_with_system` and `before_provider_request` rewrites.
- `both`: both layers, with `===== extension =====` and `===== provider =====`
  headings.

**`capture <snapshot.json>`**: Write the exact snapshot the extension receives
before resolving its session prompt. The file is validated through
`parsePromptSnapshot()` before it is written, and parent directories are
created. Existing files are overwritten. Capture still succeeds when the spec is
missing or broken.

## Options

Live-session options apply to `check` and `capture`.

**`--cwd <dir>`**: Target working directory. Defaults to the current directory.

**`--agent-dir <dir>`**: Pi config directory. Defaults to Pi's agent directory.
The CLI also sets `PI_CODING_AGENT_DIR` for the in-memory session, so extensions
that call `getAgentDir()` agree with the CLI.

**`--model <provider/id>`**: Model identity used to build the prompt. Without
it, the CLI uses Pi's configured default model or the first model in the
catalog.

**`--no-extensions`**: Disable discovered and configured extensions. Capturing
without the programmatic-prompt extension makes `capture` fail because no
snapshot is produced.

**`--no-skills`**: Disable skill discovery.

**`--no-context-files`**: Disable `AGENTS.md` and `CLAUDE.md` discovery.

**`-h`, `--help`**: Print usage to stdout and exit 0. Help takes precedence over
other arguments.

`preview` rejects live-session options. Unknown options, missing or unknown
commands, a missing snapshot path, an invalid layer, and extra positional
arguments print an error and usage to stderr and exit 1.

## Live checks from a checkout

Run `check` from the repository root:

```sh
bun src/cli.ts check
bun src/cli.ts check extension
bun src/cli.ts check provider
```

With both layers selected, the output has `===== extension =====` and
`===== provider =====` headings. The extension layer is what
`ctx.getSystemPrompt()` returns. The provider layer is the system prompt
extracted from the final provider payload, after `context_with_system` and
`before_provider_request` rewrites.

Use `--cwd`, `--agent-dir`, `--model`, `--no-extensions`, `--no-skills`, and
`--no-context-files` to control the session. Run `bun src/cli.ts --help` for the
full list. A spec error still prints the fallback layers to stdout, writes the
diagnostic to stderr, and exits nonzero.

## Capture a snapshot fixture

`capture` saves the exact snapshot the extension receives for the first turn.
The snapshot contains the pre-spec `basePrompt`, Pi's structured options, and
the resolved `agentDir`:

```sh
bun src/cli.ts capture my-agent-snapshot.json
```

The CLI validates the snapshot before writing it, so `preview` accepts the
result. You can then test the same spec offline:

```sh
bun src/cli.ts preview my-agent-snapshot.json
```

Capture still succeeds when the spec is missing or broken, because the snapshot
is written before the spec runs. This makes it useful for reproducing a live
failure offline.

For fixture fields and strict validation, see the
[prompt snapshot reference](../reference/prompt-snapshot.md). For the offline
workflow, see [Preview a spec offline](preview-offline.md).

## Behaviour and exit status

`preview`:

1. Reads and parses the fixture as JSON.
2. Validates it with `parsePromptSnapshot()`, which rejects unknown properties
   and invalid field shapes or enum values.
3. Resolves the spec once with the stateless preview resolver.
4. Writes the resolved prompt, or `snapshot.basePrompt` when the prompt passes
   through, to stdout followed by a newline.

`check` writes the selected layers to stdout. If the programmatic-prompt
extension reports a spec error, the fallback layers still go to stdout, each
diagnostic goes to stderr, and the command exits 1.

`capture` writes pretty-printed JSON followed by a newline. It prints nothing to
stdout on success.

| Outcome                                      | stdout               | stderr          | Exit code |
| -------------------------------------------- | -------------------- | --------------- | --------- |
| Successful preview or check                  | Prompt text          | Empty           | 0         |
| Successful capture                           | Empty                | Empty           | 0         |
| Help requested                               | Usage text           | Empty           | 0         |
| Spec error                                   | Fallback prompt text | Error message   | 1         |
| Invalid arguments                            | Empty                | Error and usage | 1         |
| Invalid fixture or unreadable file           | Empty                | Error message   | 1         |
| No snapshot captured or live-session failure | Empty                | Error message   | 1         |

`preview` still prints the fallback prompt for a spec error so you can see what
Pi would use. `capture` writes the raw snapshot before the spec runs, so a
broken spec does not prevent fixture creation.

## Related commands

The Pi extension also registers a `programmatic-prompt` slash command with
`check` and `echo`. Those commands preview the latest spec file without changing
the active session prompt. See
[Check a prompt spec live](../how-to/capture-and-check-live-prompt.md).
