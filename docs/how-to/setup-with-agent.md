# Set up a prompt spec with your agent

Have your Pi agent write `<agent-dir>/programmatic-prompt.ts` from your
requirements. This is the recommended way to use pi-programmatic-prompt: you
install the package, then describe the prompt changes you want.

## Install the package

Install the package before asking your agent to write the spec. See
[Install the package in Pi](install-in-pi.md) for the install command.

Restart Pi or run `/reload` after installing so Pi loads the extension. An
active extension with no spec is inert and leaves Pi's normal prompt in place.

## Build with the slash command

In Pi, run:

```text
/programmatic-prompt build
```

You can pass an initial change request in the same command:

```text
/programmatic-prompt build omit the <docs> section and shorten skill listings
```

The command sends your agent a workflow prompt containing the installed
package's local documentation root and paths to the files it needs. The agent
reads those local files so its instructions match the installed package version
instead of the public site. When you did not pass a request, the agent asks what
you would like to change before editing anything.

The agent edits only `<agent-dir>/programmatic-prompt.ts`, then asks you to run
`/programmatic-prompt echo` and choose **Send to agent**. The preview returns to
the same agent, which compares it with your requirements, fixes mismatches, and
repeats the loop until you are satisfied. It then suggests starting `/new` for a
clean session or running `/reload` to apply the change to the current session,
noting that reloading changes the leading system prompt and invalidates Pi's
provider prefix cache.

If the installed package's documentation files are missing, the command reports
an error instead of sending the workflow prompt.

## Manual request fallback

You can still paste a request directly to your agent. The request below links to
the Markdown version of this guide, which gives your agent direct links to the
documentation it needs:

- [Prompt snapshot reference](../reference/prompt-snapshot.md): snapshot fields
  and the `basePrompt`/`options` split.
- [Return contract](../reference/return-contract.md): accepted return values,
  pass-through behavior, and errors.
- [Customize prompt sections](customize-prompt-sections.md): splitting tag
  blocks, the `takeTag()` helper, and rebuilding sections from structured
  options.
- [Example spec](../examples/programmatic-prompt.md): complete working spec that
  removes `<docs>`, reorders blocks, and rebuilds `<available_skills>`.
- [Check a prompt spec live](capture-and-check-live-prompt.md):
  `/programmatic-prompt check` and `/programmatic-prompt echo` previews.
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

### Example request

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
[example spec](../examples/programmatic-prompt.md).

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

When the preview looks right, run `/reload` to apply it, or start a `/new`
session for a clean session. Reloading replaces the session's system prompt and
invalidates Pi's provider prefix cache, as does editing other Pi-native prompt
inputs such as `SYSTEM.md`.
