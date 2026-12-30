# Capture and CLI notes

Reference notes for agents editing `src/capture.ts`, `src/live-session.ts`,
`src/cli.ts`, or their tests. Load these when building or debugging live prompt
capture, or changing the CLI, snapshot capture handoff, or provider-layer
harness. See [`cli.md`](cli.md) for contributor CLI usage.

- `src/cli.ts` accepts `preview`, `check`, and `capture`. Keep the live-session
  import lazy inside `check`/`capture` so `preview` still runs when the Pi
  runtime peer dependency is absent.
- `src/live-session.ts` owns the in-memory Pi session shared by CLI `check` and
  `capture`. It loads normal resources, sets `PI_CODING_AGENT_DIR` to the
  resolved `--agent-dir`, binds a fake UI context to collect programmatic-prompt
  notifications, and intercepts `fetch` so no provider request goes out.
- The CLI provider layer is captured by an inline extension loaded after
  discovered extensions, so its `before_provider_request` handler sees the final
  payload. Do not replace `session.agent.streamFunction` without preserving
  `streamOptions`, because that carries `onPayload`.
- `src/capture.ts` owns the internal `PI_PROGRAMMATIC_PROMPT_CAPTURE_PATH`
  handoff. The extension writes the raw snapshot before resolving the spec, so
  `capture` still works for missing or broken specs. The CLI validates the file
  with `parsePromptSnapshot()` before writing the requested output.
