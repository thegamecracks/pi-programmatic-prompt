# Install the package in Pi

Install `@thegamecracks/pi-programmatic-prompt` as a discovered Pi package so Pi
can reload it through its normal lifecycle.

## Install from npm

Install the published package:

```sh
pi install npm:@thegamecracks/pi-programmatic-prompt@1.0.0
```

Pi reads the package's `pi.extensions` manifest and loads its extension entry
point. After changing the spec or context files (`SYSTEM.md`,
`APPEND_SYSTEM.md`, `AGENTS.md`), run `/reload` in Pi.

Next, [set up a prompt spec with your agent](setup-with-agent.md) to write
`<agent-dir>/programmatic-prompt.ts` from your requirements, or continue to
verify the install with a hand-written spec below.

## Install from a local checkout

From the directory that contains your `pi-programmatic-prompt` checkout, run:

```sh
pi install ./pi-programmatic-prompt
```

## Quick-test a checkout without installing

If you want to try a checkout once, pass it to Pi with `-e`:

```sh
pi -e ./pi-programmatic-prompt
```

This path skips the package discovery and reload lifecycle that `pi install`
uses. Use package discovery for normal work and keep `-e` for short experiments.

## Verify the extension is active

Create `<agent-dir>/programmatic-prompt.ts` with a spec that returns
`snapshot.basePrompt` plus a visible sentence, run `/reload`, and ask Pi a
question. The reply should follow the spec.

If the extension is missing or the spec fails, Pi notifies you in the session
and mentions `/reload` in the message. Check that the spec default-exports a
function and returns a string, `undefined`, or `null`, then reload again. For
symptom-by-symptom fixes, see
[Troubleshoot a prompt spec in Pi](troubleshoot-live-spec.md).

The recommended next step is to have your Pi agent write the spec from your
requirements. See [Set up a prompt spec with your agent](setup-with-agent.md)
for the request template and verification workflow.
