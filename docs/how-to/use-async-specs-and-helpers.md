# Use async specs and helper modules

Run asynchronous work while building the prompt, and split a spec across helper
files next to `programmatic-prompt.ts`.

## Await asynchronous work in a spec

Make the default export `async` when the spec needs to read a file or do other
asynchronous work. The extension waits for the promise before fixing the session
prompt:

```ts
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export default async function (snapshot) {
  const addition = await readFile(
    join(snapshot.agentDir, "extra-instructions.md"),
    "utf8",
  );
  return `${snapshot.basePrompt}\n\n${addition.trim()}`;
}
```

A rejected promise is treated as a spec failure: Pi uses the fallback base
prompt and notifies you once. See the
[return contract](../reference/return-contract.md) for the other result types
and error rules.

## Split a spec across modules

Create helper files next to `programmatic-prompt.ts` and import them with
relative paths. Specs run as Bun modules, so relative `.ts` imports and `node:`
built-ins work:

```ts
// prompt-helpers.ts
export function buildSkillsBlock(
  skills: Array<{ name: string; description: string }>,
): string {
  const lines = skills
    .map((skill) => `- ${skill.name}: ${skill.description}`)
    .join("\n");
  return lines ? `<available_skills>\n${lines}\n</available_skills>` : "";
}
```

```ts
// programmatic-prompt.ts
import { buildSkillsBlock } from "./prompt-helpers.ts";

export default function (snapshot) {
  return [snapshot.basePrompt.trim(), buildSkillsBlock(snapshot.options.skills)]
    .filter((block) => block.length > 0)
    .join("\n\n");
}
```

Package imports resolve through Bun starting from the spec's directory.

## Reload after editing

Run `/reload` in Pi after changing `programmatic-prompt.ts`. Changes to helper
files are not picked up by `/reload`: Bun caches imported helper modules for the
life of the Pi process, and the resolver only cache-busts the spec file itself.
Restart Pi after editing a helper until
[issue #2](https://github.com/thegamecracks/pi-programmatic-prompt/issues/2) is
fixed. Keep fast-changing logic in `programmatic-prompt.ts` if you want
`/reload` alone to refresh it.

The offline preview CLI starts a fresh Bun process on every run, so it picks up
spec and helper edits immediately. See
[Preview a spec offline](preview-offline.md).
