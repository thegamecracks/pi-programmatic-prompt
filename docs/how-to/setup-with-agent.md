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
