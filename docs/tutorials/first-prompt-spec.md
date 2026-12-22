# Write your first prompt spec

You'll install `@thegamecracks/pi-programmatic-prompt` in Pi, write a prompt
spec that appends an instruction to Pi's base prompt, reload it in a session,
and preview the spec offline.

You need Pi installed, plus this repository checked out locally for the offline
preview later. The steps assume your Pi agent directory is `~/.pi/agent`; if you
set `PI_CODING_AGENT_DIR`, use that directory instead.

You can skip the manual spec steps by having your Pi agent write the spec from
your requirements. Install the package below, then follow
[Set up a prompt spec with your agent](../how-to/setup-with-agent.md). The rest
of this tutorial shows the manual workflow.

## Install the package

Install the published package from npm:

```sh
pi install npm:@thegamecracks/pi-programmatic-prompt@1.0.0
```

Pi records the package and loads the extension from its `pi.extensions`
manifest. If Pi is already running, restart it or run `/reload` in the session.

## Add a prompt spec

Create `~/.pi/agent/programmatic-prompt.ts` with this content:

```ts
export default function (snapshot) {
  return `${snapshot.basePrompt}\n\nAlways answer in bullet points.`;
}
```

The file default-exports a function. Pi calls it with a snapshot of the base
prompt, and whatever string it returns becomes the session prompt. To have your
Pi agent write this file from your requirements instead, see
[Set up a prompt spec with your agent](../how-to/setup-with-agent.md).

## Reload the spec in Pi

If Pi is not running, start it. In a session, run:

```text
/reload
```

Ask Pi a question that normally gets a paragraph answer, such as "What is a hash
table?". You should get a bulleted list back. Notice that the instruction never
went into `AGENTS.md` or `SYSTEM.md`; it came from `programmatic-prompt.ts`.

Edit the file and run `/reload` again. Change the sentence to
`Always answer with one short paragraph.` and ask the same question. The reply
should switch to a single paragraph, because Pi rebuilt the extension runtime
and re-evaluated the changed spec.

## Preview the spec offline

The preview CLI runs a spec against a saved snapshot fixture without starting
Pi. Copy the example fixture to a temporary file:

```sh
cp examples/snapshot.json /tmp/first-snapshot.json
```

Open `/tmp/first-snapshot.json` and change its `"agentDir"` value to the
absolute path of your Pi agent directory, for example:

```json
"agentDir": "/home/you/.pi/agent",
```

Run the preview from the repository root:

```sh
bun src/cli.ts preview /tmp/first-snapshot.json
```

The command prints the prompt the spec returns for the fixture. Its last line
should be `Always answer with one short paragraph.` The base prompt above it
comes from the fixture, so it differs from your live Pi session.

If the command prints an error on stderr and exits nonzero, read the message,
fix the spec, and run it again.

You've installed the package, written and reloaded a spec in Pi, changed it, and
previewed it offline. Next, read the
[prompt snapshot reference](../reference/prompt-snapshot.md) for the full set of
fields available to a spec, or the
[prompt lifecycle explanation](../explanation/prompt-lifecycle.md) for why the
prompt stays fixed between reloads. You can also
[set up a prompt spec with your agent](../how-to/setup-with-agent.md) from a
plain-language request.
