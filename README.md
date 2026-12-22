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

Install the package first:

```sh
pi install npm:@thegamecracks/pi-programmatic-prompt@1.0.0
```

Restart Pi or run `/reload` after installing so Pi loads the extension. An
active extension with no spec is inert and leaves Pi's normal prompt in place.

Inside Pi, run:

```text
/programmatic-prompt build
```

Or pass an initial change request:

```text
/programmatic-prompt build omit the <docs> section and shorten skill listings
```

The command sends your agent a workflow prompt that points it at this installed
package's local documentation, asks what you would like to change when you did
not pass a request, and edits `<agent-dir>/programmatic-prompt.ts`. After each
edit, it asks you to run `/programmatic-prompt echo` and choose **Send to
agent** so the agent can verify the preview and correct any mismatches. When you
are satisfied, it suggests starting a `/new` session or using `/reload` to apply
the change to the current session.

### Manual request

You can also send your agent a request yourself. Adapt the list and keep the
link so the agent can find the setup guide and its linked references:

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
then run `/reload` in Pi.

## How it works

On the first turn of an extension runtime, the extension captures Pi's prompt
inputs and resolves the spec once; later turns reuse that fixed session prompt.

```mermaid
flowchart TD
  Pi["Pi runtime"] -->|"before_agent_start"| Extension["Prompt extension"]
  Extension -->|"first turn of an extension runtime"| Snapshot["Prompt snapshot"]
  Snapshot --> Spec["Prompt spec"]
  Spec -->|"string"| Authored["Authored prompt"]
  Spec -->|"spec error"| Fallback["Base prompt fallback"]
  Authored --> Session["Session prompt"]
  Fallback --> Session
  Session -->|"reused on later turns"| Provider["Provider system prompt"]
  Spec -->|"missing, undefined, or null"| Normal["Pi's normal prompt"]
  Normal --> Provider
  Reload["/reload or session replacement"] -.->|"starts a new extension runtime"| Extension
```

## Documentation

Rendered documentation lives at
<https://blog.thegamecracks.xyz/pi-programmatic-prompt/>.

- [Write your first prompt spec](docs/tutorials/first-prompt-spec.md): install
  the package, author a spec, and reload it in Pi.
- [Set up a prompt spec with your agent](docs/how-to/setup-with-agent.md): the
  recommended agent-assisted workflow, with links to install, live-check,
  section-customization, and troubleshooting guides.
- [How-to guides](docs/how-to/install-in-pi.md): install the package, check a
  live spec before reloading, rewrite prompt sections, use async specs and
  helper modules, and troubleshoot live failures.
- [Reference](docs/reference/prompt-snapshot.md): the prompt snapshot fields,
  spec return contract, and [glossary](GLOSSARY.md).
- [Explanation](docs/explanation/prompt-lifecycle.md): how extension runtimes,
  prompt caching, and error fallback work, plus the
  [architecture decision](docs/adr/0001-runtime-fixed-prompt-at-extension-layer.md).
- [Contributing](docs/contributing/development.md): development setup, checks,
  and documentation builds.

## Development

See [Development](docs/contributing/development.md) for prerequisites, tests,
checks, and documentation builds.
