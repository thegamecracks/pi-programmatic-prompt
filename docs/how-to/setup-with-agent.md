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

The `build` command registers a `show_programmatic_prompt` tool in the current
session. The agent edits only `<agent-dir>/programmatic-prompt.ts`, calls the
tool after each edit to preview the latest spec, compares the preview with your
requirements, and fixes mismatches until you are satisfied. It then suggests
starting `/new` for a clean session or running `/reload` to apply the change to
the current session, noting that reloading changes the leading system prompt and
invalidates Pi's provider prefix cache.

The tool stays available for the rest of the current session. It disappears when
`/new`, `/reload`, or exiting Pi starts a fresh extension runtime; run
`/programmatic-prompt build` again to register it in the new session.

If the installed package's documentation files are missing, the command reports
an error instead of registering the tool or sending the workflow prompt.

## Without the build command

If you ask your agent to edit `<agent-dir>/programmatic-prompt.ts` directly
instead of running `/programmatic-prompt build`, `show_programmatic_prompt` is
not registered. Verify the spec yourself with `/programmatic-prompt check` or
`/programmatic-prompt echo`, and paste or describe the result if you want the
agent to use it.
