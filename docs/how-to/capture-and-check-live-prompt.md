# Check a prompt spec live

Use the `programmatic-prompt` slash command to preview the latest spec file
without applying it, or run the CLI from a checkout to inspect Pi's prompt
layers and capture a real snapshot fixture.

## Preview the latest spec in Pi

Two commands preview the spec at `<agent-dir>/programmatic-prompt.ts` from disk.
They re-read the file on every run and leave the session's fixed prompt alone,
so you can iterate before reloading.

```text
/programmatic-prompt check
/programmatic-prompt echo
```

`check` reports whether the spec is missing, failed, or returned a prompt, plus
whether that preview matches the active session prompt. A preview that differs
from the active session needs `/reload` before Pi uses it. A runtime that has
not resolved its prompt yet reports that the next turn applies the latest spec.

`echo` opens three choices:

1. Show in transcript (collapsed) adds a TUI-only entry titled "Latest spec
   preview". Expand it with Ctrl+O.
2. Send to agent sends the exact preview text as a user message, so the agent
   can read it and keep editing the spec.
3. Cancel leaves the session alone.

The preview uses the latest prompt inputs Pi captured in this runtime. If you
changed tools, skills, context files, or `SYSTEM.md`, run `/reload` before
trusting the preview.

When the preview looks right, run `/reload` to apply it. Reloading changes the
leading system prompt and invalidates Pi's provider prefix cache.

If you edit a helper module imported by the spec, `check` and `echo` still only
see the copy Bun cached for this Pi process. Restart Pi after helper edits until
[issue #2](https://github.com/thegamecracks/pi-programmatic-prompt/issues/2) is
fixed.

## Inspect prompt layers from a checkout

The CLI builds an in-memory Pi session, loads your normal resources and
extensions, and intercepts the provider transport. It never starts a real model
request.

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
[prompt snapshot reference](../reference/prompt-snapshot.md). For the full
command syntax and exit status, see the [CLI reference](../reference/cli.md).
