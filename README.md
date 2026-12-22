# pi-programmatic-prompt

A Pi package that lets `<agent-dir>/programmatic-prompt.ts` author the session
system prompt. The spec is a plain TypeScript module whose default export
receives a JSON-serializable snapshot of Pi's base prompt and structured prompt
options.

```ts
// <agent-dir>/programmatic-prompt.ts
export default function (snapshot) {
  return `${snapshot.basePrompt}\n\nAlways answer in bullet points.`;
}
```

## Quick start

Install the package from npm:

```sh
pi install npm:@thegamecracks/pi-programmatic-prompt@1.0.0
```

Write `<agent-dir>/programmatic-prompt.ts` with the spec above, then run
`/reload` in Pi. Send a message and the reply will follow the new instruction.

To preview a spec without starting Pi, run it against a saved snapshot fixture:

```sh
bun src/cli.ts preview examples/snapshot.json
```

## Documentation

Rendered documentation lives at
<https://blog.thegamecracks.xyz/pi-programmatic-prompt/>.

- [Write your first prompt spec](docs/tutorials/first-prompt-spec.md): install
  the package, author a spec, reload it in Pi, and preview it offline.
- [How-to guides](docs/how-to/install-in-pi.md): install the package, preview
  specs offline, check a live spec before reloading, set up a prompt spec with
  your agent, rewrite prompt sections, use async specs and helper modules, and
  troubleshoot live failures.
- [Reference](docs/reference/prompt-snapshot.md): the prompt snapshot fields,
  spec return contract, preview CLI, and [glossary](GLOSSARY.md).
- [Explanation](docs/explanation/prompt-lifecycle.md): how extension runtimes,
  prompt caching, and error fallback work, plus the
  [architecture decision](docs/adr/0001-runtime-fixed-prompt-at-extension-layer.md).
- [Contributing](docs/contributing/development.md): development setup, checks,
  and documentation builds.

## Development

See [Development](docs/contributing/development.md) for prerequisites, tests,
checks, and documentation builds.
