# Set up a prompt spec with your agent

Have your Pi agent write `<agent-dir>/programmatic-prompt.ts` from your
requirements. This is the recommended way to use pi-programmatic-prompt: you
install the package, then describe the prompt changes you want.

## Install the package

Install the package before asking your agent to write the spec. See
[Install the package in Pi](install-in-pi.md) for npm and local-checkout
commands.

Restart Pi or run `/reload` after installing so Pi loads the extension. An
active extension with no spec is inert and leaves Pi's normal prompt in place.

## Context for your agent

The request below links to the Markdown version of this guide, which gives your
agent direct links to the documentation it needs:

- [Prompt snapshot reference](../reference/prompt-snapshot.md): snapshot fields
  and the `basePrompt`/`options` split.
- [Return contract](../reference/return-contract.md): accepted return values,
  pass-through behavior, and errors.
- [Customize prompt sections](customize-prompt-sections.md): splitting tag
  blocks, the `takeTag()` helper, and rebuilding sections from structured
  options.
- [Example spec](../../examples/programmatic-prompt.ts): complete working spec
  that removes `<docs>`, reorders blocks, and rebuilds `<available_skills>`.
- [Check a prompt spec live](capture-and-check-live-prompt.md):
  `/programmatic-prompt check` and `/programmatic-prompt echo` previews.
- [Preview a spec offline](preview-offline.md): CLI fixture preview from a
  checkout.
- [Troubleshoot a prompt spec in Pi](troubleshoot-live-spec.md):
  symptom-by-symptom fixes when the prompt does not change.

## What your agent should do

Your agent only needs to touch `<agent-dir>/programmatic-prompt.ts`. Give it
these instructions when asking for a spec:

- Find `<agent-dir>` from Pi's agent directory. Respect `PI_CODING_AGENT_DIR`
  when it is set; otherwise use `~/.pi/agent`.
- Check for an existing `programmatic-prompt.ts` first. Read it and preserve
  behavior the user did not ask to change.
- Write or edit the default-exported function that receives the
  [prompt snapshot](../reference/prompt-snapshot.md) and returns a string based
  on `snapshot.basePrompt` and `snapshot.options`.
- Keep unrelated prompt sections intact, and leave the prompt unchanged when a
  requested section is absent.
- Do not edit the installed package, `SYSTEM.md`, `APPEND_SYSTEM.md`, or
  `AGENTS.md`; the spec is the only file needed.

## Ask your agent

Describe the prompt changes you want. You can start from this request, which
removes documentation, shortens skill listings, and directs agents to the
`skill` tool:

```text
Help me configure my pi-programmatic-prompt spec. Read the agent setup guide first: https://blog.thegamecracks.xyz/pi-programmatic-prompt/docs/how-to/setup-with-agent/index.md

Write or edit the spec at <agent-dir>/programmatic-prompt.ts. Respect PI_CODING_AGENT_DIR when it is set; otherwise use ~/.pi/agent. Preserve behavior I did not ask to change. I want my system prompt to:
1. Skip the <docs> section.
2. Omit <location> tags in skills.
3. Correct the paragraph under <skills> to suggest the skill tool for loading a skill's file, and to use the read tool after resolving relative paths.
Everything else can be preserved as-is.
```

Adapt the list to your own requirements. For changes that rebuild sections from
structured data, point your agent to
[Customize prompt sections](customize-prompt-sections.md) and the
[example spec](../../examples/programmatic-prompt.ts).

## What the example changes

For that request, the resulting spec leaves the rest of Pi's base prompt alone
and changes three things:

- removes the `<docs>...</docs>` section;
- removes the `<location>...</location>` line from each skill entry in
  `<available_skills>`;
- replaces the skills paragraph so agents load a skill's file with the `skill`
  tool, which returns the skill's base directory, then resolve relative paths
  against that directory and use the `read` tool with absolute paths for the
  rest of the skill's files.

## Verify the result

Ask the agent to verify its spec without reloading first. In Pi, run:

```text
/programmatic-prompt echo
```

Choose **Send to agent**. The agent receives a preview of the latest spec file
and can compare it with your requirements. Run `/programmatic-prompt check` for
a short status, including whether the preview differs from the active session
prompt. Both commands re-read the spec from disk and leave the current session
prompt alone.

When the preview looks right, run `/reload` to apply it. Reloading replaces the
session's system prompt and invalidates Pi's provider prefix cache, as does
editing other Pi-native prompt inputs such as `SYSTEM.md`. Start a fresh session
if you want to avoid changing the current one.

If you have a local checkout, you can also use the
[live prompt CLI](capture-and-check-live-prompt.md#inspect-prompt-layers-from-a-checkout)
or the [offline preview](preview-offline.md) against a snapshot fixture.
