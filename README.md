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

You can ask your Pi agent to write a prompt spec from your requirements. Install
the package first:

```sh
pi install npm:@thegamecracks/pi-programmatic-prompt@1.0.0
```

Restart Pi or run `/reload`, then send your agent a request like this. Adapt the
list and keep the link so the agent can find the setup guide and its linked
references:

```text
Help me configure my pi-programmatic-prompt spec. Read the agent setup guide first: https://blog.thegamecracks.xyz/pi-programmatic-prompt/docs/how-to/setup-with-agent/index.md

Write or edit the spec at <agent-dir>/programmatic-prompt.ts. Respect PI_CODING_AGENT_DIR when it is set; otherwise use ~/.pi/agent. Preserve behavior I did not ask to change. I want my system prompt to:
1. Skip the <docs> section.
2. Omit <location> tags in skills.
3. Correct the paragraph under <skills> to suggest the skill tool for loading a skill's file, and to use the read tool after resolving relative paths.
Everything else can be preserved as-is.
```

Run `/programmatic-prompt echo` in Pi and choose **Send to agent** to let the
agent compare the preview with your requirements. When the preview looks right,
run `/reload` to apply it. See
[Set up a prompt spec with your agent](docs/how-to/setup-with-agent.md) for the
full workflow.

If you'd rather write the spec yourself, create
`<agent-dir>/programmatic-prompt.ts` from the snippet at the top of this page,
then run `/reload` in Pi. To preview a spec without starting Pi, run it against
a saved snapshot fixture:

```sh
bun src/cli.ts preview examples/snapshot.json
```

## Documentation

Rendered documentation lives at
<https://blog.thegamecracks.xyz/pi-programmatic-prompt/>.

- [Write your first prompt spec](docs/tutorials/first-prompt-spec.md): install
  the package, author a spec, reload it in Pi, and preview it offline.
- [Set up a prompt spec with your agent](docs/how-to/setup-with-agent.md): the
  recommended agent-assisted workflow, with links to install, preview,
  live-check, section-customization, and troubleshooting guides.
- [How-to guides](docs/how-to/install-in-pi.md): install the package, preview
  specs offline, check a live spec before reloading, rewrite prompt sections,
  use async specs and helper modules, and troubleshoot live failures.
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
