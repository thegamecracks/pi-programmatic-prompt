# Set up a prompt spec with your agent

Have your Pi agent write `<agent-dir>/programmatic-prompt.ts` from your
requirements. You install the package; your agent creates or edits the spec.

## Install the package

Install the package before asking your agent to write the spec. See
[Install the package in Pi](install-in-pi.md) for npm and local-checkout
commands.

Restart Pi or run `/reload` after installing so Pi loads the extension. An
active extension with no spec is inert and leaves Pi's normal prompt in place.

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
Help me set up my pi-programmatic-prompt extension. I want my system prompt to:
1. Skip the <docs> section.
2. Omit <location> tags in skills.
3. Correct the paragraph under <skills> to suggest the skill tool for loading a skill's file, and to use the read tool after resolving relative paths.
Everything else can be preserved as-is.
```

Adapt the list to your own requirements. For changes that rebuild sections from
structured data, point your agent to
[Customize prompt sections](customize-prompt-sections.md).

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

TODO: Fill in agent-run verification steps once
[issue #1](https://github.com/thegamecracks/pi-programmatic-prompt/issues/1)
adds a built-in way to capture or check the live prompt.

Until then, run `/reload` in Pi to apply the spec to the current session.
Reloading replaces the session's system prompt and invalidates Pi's provider
prefix cache, as does editing other Pi-native prompt inputs such as `SYSTEM.md`.
Start a fresh session if you want to check the result without changing the
current session.

If you have a local checkout, you can also run the optional
[offline preview](preview-offline.md) against a snapshot fixture before
reloading.
