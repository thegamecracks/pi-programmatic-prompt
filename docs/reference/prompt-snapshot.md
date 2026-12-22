# Prompt snapshot

A prompt snapshot is the deep-frozen, plain-data input passed to the default
export of `<agent-dir>/programmatic-prompt.ts`. The extension builds it from
Pi's `before_agent_start` event on the first turn of an extension runtime; the
preview CLI builds it from a saved fixture, and the capture CLI saves the
snapshot the extension received.

The contract is declared in `src/prompt-snapshot.ts` and re-exported from
`src/index.ts`.

## Shape

```ts
interface PromptSnapshot {
  basePrompt: string;
  agentDir: string;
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

## Fields

**`basePrompt`**: The chained system prompt Pi rendered at the start of the
extension runtime, before the spec runs.

**`agentDir`**: Pi's agent config directory. The spec path resolves to
`<agentDir>/programmatic-prompt.ts`.

**`options`**: Pi's normalized structured prompt options.

- `cwd`: working directory for the session.
- `selectedTools`, `hiddenTools`: tool names selected or hidden for the session.
- `toolSnippets`: tool name mapped to its short description.
- `toolGuidelines`: tool name mapped to its guideline strings.
- `promptGuidelines`: prompt guideline strings.
- `appendSystemPrompt`: appended system prompt text.
- `sections`: named prompt sections.
- `contextFiles`: context files with `path` and `content`.
- `skills`: skill entries with name, description, paths, source info, and
  `disableModelInvocation`.
- `customPrompt`: optional custom prompt text.
- `forceSystemPrompt`: optional forced system prompt text.
- `model`: optional model identity with `id`, `name`, and `provider`.

## Freezing and validation

`createPromptSnapshot(input)` trusts Pi's typed runtime input. It clones with
`structuredClone()` and recursively freezes the copy, so a spec cannot mutate
objects shared with the extension.

`parsePromptSnapshot(value)` is the strict validation seam for saved preview
fixtures. It checks required fields, array element shapes, string records, and
the `scope` and `origin` enum values, and rejects unknown properties on the
snapshot, `options`, context files, skills, source info, and model. It returns a
frozen snapshot built through `createPromptSnapshot()`.

Malformed fixtures throw an `Error` whose message starts with
`Invalid prompt snapshot:`. See the [preview CLI reference](cli.md) for how the
CLI reports these errors.
