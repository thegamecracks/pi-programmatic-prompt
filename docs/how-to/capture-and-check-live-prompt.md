# Check a prompt spec live

Use the `programmatic-prompt` slash command to preview the latest spec file
without applying it.

## Preview the latest spec in Pi

Two commands preview the spec at `<agent-dir>/programmatic-prompt.ts` from disk.
They re-read the file on every run and leave the session's fixed prompt alone,
so you can iterate before reloading.

```text
/programmatic-prompt check
/programmatic-prompt echo
```

`check` reports whether the spec is missing, failed, or returned a prompt, plus
whether that preview matches the active session prompt. A preview that differs
from the active session needs `/reload` before Pi uses it. A runtime that has
not resolved its prompt yet reports that the next turn applies the latest spec.

`echo` opens three choices:

1. Show in transcript (collapsed) adds a TUI-only entry titled "Latest spec
   preview". Expand it with Ctrl+O.
2. Send to agent sends the exact preview text as a user message, so the agent
   can read it and keep editing the spec.
3. Cancel leaves the session alone.

A preview is a stateless resolution of the latest spec file, separate from the
fixed prompt in the active extension runtime:

```mermaid
flowchart TD
  Spec["Prompt spec file"] -->|"first turn resolves and fixes"| Session["Fixed session prompt"]
  Spec -->|"check or echo re-reads the latest file"| Preview["Prompt preview"]
  Preview --> Check["check reports whether the preview matches the active session prompt"]
  Check -->|"differs"| Reload["Run /reload or replace the session"]
  Reload -.->|"starts a new extension runtime"| Session
```

The preview uses the latest prompt inputs Pi captured in this runtime. If you
changed tools, skills, context files, or `SYSTEM.md`, run `/reload` before
trusting the preview.

When the preview looks right, run `/reload` to apply it. Reloading changes the
leading system prompt and invalidates Pi's provider prefix cache.

If you edit a helper module imported by the spec, `check` and `echo` still only
see the copy cached for this Pi process. Restart Pi after helper edits until
[issue #2](https://github.com/thegamecracks/pi-programmatic-prompt/issues/2) is
fixed.
