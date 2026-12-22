# Write your first prompt spec

You'll install `@thegamecracks/pi-programmatic-prompt` in Pi, write a prompt
spec that appends an instruction to Pi's base prompt, and reload it in a
session.

You need Pi installed. The steps assume your Pi agent directory is
`~/.pi/agent`; if you set `PI_CODING_AGENT_DIR`, use that directory instead.

You can skip the manual spec steps by having your Pi agent write the spec from
your requirements. Install the package below, then follow
[Set up a prompt spec with your agent](../how-to/setup-with-agent.md). The rest
of this tutorial shows the manual workflow.

## Install the package

Install the published package from npm:

```sh
pi install npm:@thegamecracks/pi-programmatic-prompt@2.0.0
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

You've installed the package, written and reloaded a spec in Pi, and changed it.
Run `/programmatic-prompt check` in Pi at any time to preview the latest spec
file without applying it. Next, read the
[prompt snapshot reference](../reference/prompt-snapshot.md) for the full set of
fields available to a spec, or the
[prompt lifecycle explanation](../explanation/prompt-lifecycle.md) for why the
prompt stays fixed between reloads. You can also
[set up a prompt spec with your agent](../how-to/setup-with-agent.md) from a
plain-language request.
