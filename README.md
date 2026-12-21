# pi-programmatic-prompt

A Pi package that lets `<agent-dir>/programmatic-prompt.ts` author the system
prompt. The spec is a plain TypeScript module default-exporting a function that
receives a JSON-serializable snapshot of Pi's base prompt and structured prompt
options.

```ts
// <agent-dir>/programmatic-prompt.ts
export default function (snapshot) {
  return `${snapshot.basePrompt}\n\nAlways answer in bullet points.`;
}
```

## Behavior

- **Extension layer only.** The extension runs in `before_agent_start` and
  returns a complete `systemPrompt` string. It consumes the chained prompt from
  earlier handlers and treats itself as the final prompt author; extensions
  loaded after it can still override the result.
- **Fixed per extension runtime.** The spec is evaluated once on the first
  `before_agent_start` of an extension runtime and cached, so the prompt stays
  byte-identical across turns. Pi reconstructs extensions and resources on
  `/reload`, `/new`, `/resume`, and `/fork`; a fresh runtime re-evaluates the
  spec.
- **Missing spec is inert.** If `<agent-dir>/programmatic-prompt.ts` does not
  exist, the extension does nothing and Pi's normal prompt is used.
- **Errors fall back and freeze.** If the spec fails to load or throws, the
  extension uses the base prompt captured on the first turn for the rest of that
  runtime, notifies once with the error and a `/reload` hint, and never retries
  per turn. Fix the file and run `/reload` to recover.
- **Prompt ownership.** Returning a complete prompt means any change to the
  authored string changes the provider's leading system prompt and is a cache
  miss. Keeping the output stable across turns avoids prompt-driven prefix
  invalidation.

## Snapshot contract

The snapshot contract lives in `src/prompt-snapshot.ts` and is re-exported from
the package entry point `src/index.ts`. The spec receives a deep-frozen,
plain-data copy of:

```ts
interface PromptSnapshot {
  basePrompt: string; // chained default prompt at the first turn
  agentDir: string; // Pi agent config directory
  options: {
    cwd: string;
    selectedTools: string[];
    hiddenTools: string[];
    toolSnippets: Record<string, string>;
    toolGuidelines: Record<string, string[]>;
    promptGuidelines: string[];
    appendSystemPrompt: string;
    sections: Record<string, string>;
    contextFiles: Array<{ path: string; content: string }>;
    skills: Array<{
      name: string;
      description: string;
      filePath: string;
      baseDir: string;
      sourceInfo: {
        path: string;
        source: string;
        scope: "user" | "project" | "temporary";
        origin: "package" | "top-level";
        baseDir?: string;
        changelogPath?: string;
      };
      disableModelInvocation: boolean;
    }>;
    customPrompt?: string;
    forceSystemPrompt?: string;
    model?: { id: string; name: string; provider: string };
  };
}
```

`createPromptSnapshot()` trusts Pi's typed runtime input and owns the single
clone and deep freeze. `parsePromptSnapshot()` is the strict validation seam for
saved preview fixtures: it checks the required shape and enum values, and
rejects unknown properties on structured objects.

### Return contract

| Spec result                   | Result                                                         |
| ----------------------------- | -------------------------------------------------------------- |
| `string` (including `""`)     | Used as the final system prompt.                               |
| `undefined` or `null`         | Pass through Pi's base prompt without forcing an override.     |
| Any other value               | Treated as an error: fallback prompt frozen and notified once. |
| Thrown error / invalid module | Treated as an error: fallback prompt frozen and notified once. |

## Installation

From this repository's parent directory, install it as a local Pi package so it
is discovered and reloaded by `/reload`:

```sh
pi install ./pi-programmatic-prompt
```

Pi loads the extension from the package's `pi.extensions` manifest. Using
`pi -e ./pi-programmatic-prompt` is a quick-test path and does not have the same
reload lifecycle; use package discovery for normal use.

Create `<agent-dir>/programmatic-prompt.ts` and edit it as needed. Run `/reload`
inside Pi after changing the spec or context files (`SYSTEM.md`,
`APPEND_SYSTEM.md`, `AGENTS.md`).

## Preview CLI

Preview a spec offline against a saved snapshot fixture without starting a Pi
session or touching the network:

```sh
bun src/cli.ts preview examples/snapshot.json
```

The CLI reads the fixture, validates it, resolves the spec at
`<snapshot.agentDir>/programmatic-prompt.ts`, and prints the resulting prompt to
stdout. Spec errors still print the fallback prompt to stdout, report the error
on stderr, and exit nonzero. Run `bun src/cli.ts --help` for usage.

The `examples/` directory contains a sample spec and snapshot showing how to
drop `<docs>`, move `<addendum>` before `<rules>`, and rebuild
`<available_skills>` from `snapshot.options.skills`.

## Documentation

Rendered documentation lives at
<https://thegamecracks.github.io/pi-programmatic-prompt/>. Build it locally with
`./scripts/docs.sh build` or preview it with `./scripts/docs.sh serve`; see
`docs/zensical.md` for setup and page maintenance.

## Development

See `AGENTS.md` for commands and implementation notes. Use Bun 1.5+:

```sh
bun install
bun test
bun run check
bun run fmt
bun run lint
```

## Design records

- `GLOSSARY.md`: canonical terms for the spec, snapshot, and prompt lifecycle.
- `docs/adr/0001-runtime-fixed-prompt-at-extension-layer.md`: why the prompt is
  authored at the extension layer and fixed per extension runtime.
