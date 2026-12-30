# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.0.1] - 2026-12-30

### Added

- The README now embeds a demo recording of the `/programmatic-prompt build` workflow, replacing the inline example spec.

### Fixed

- Request transcripts now mirror the fixed authored prompt and current tool loadout in `context_with_system`, clearing later system patches, so transcript-replaying extensions such as [pi-cached-compaction](https://github.com/nicobailon/pi-cached-compaction) rebuild requests with the same system prompt and tools as the live provider payload instead of falling back to Pi's structured base prompt.

## [2.0.0] - 2026-12-22

### Added

- `show_programmatic_prompt` lets `/programmatic-prompt build` agents preview the latest spec from disk and compare it with the active session prompt. The tool stays available for the rest of the session until `/new`, `/reload`, or exiting Pi.
- Mermaid diagrams in the README and documentation explain the prompt lifecycle, return contract, and live preview workflow.
- `/programmatic-prompt build [request]` sends the agent a workflow prompt backed by the installed package's local docs for authoring and verifying the prompt spec.
- `/programmatic-prompt` argument completion suggests `check`, `echo`, and `build` with descriptions.
- Harbor eval tasks under `evals/` exercise the `/programmatic-prompt build` kickoff against snapshot fixtures, with oracle-validated reference specs, semantic assertions, and protected-file guardrails.

### Changed

- The `/programmatic-prompt build` workflow verifies each edit with `show_programmatic_prompt` instead of asking the user to relay previews through `echo`.
- `/programmatic-prompt echo` directly appends the collapsed preview to the transcript for user debugging.

### Fixed

- Edited prompt specs are re-evaluated on every resolution, including `/programmatic-prompt echo`, `/reload`, and new runtimes. Specs are imported from a unique sibling copy so Pi's jiti module cache no longer serves stale code, while relative imports still resolve.

### Removed

- **Breaking:** Manual request instructions and the fallback guide were removed from the README and agent setup guide, so users can no longer point their agents to those instructions to request prompt changes manually. Use `/programmatic-prompt build` instead.
- The **Send to agent** option from `/programmatic-prompt echo`.

## [1.0.0] - 2026-12-21

This is the first release of @thegamecracks/pi-programmatic-prompt! 🎉

[Unreleased]: https://github.com/thegamecracks/pi-programmatic-prompt/compare/v2.0.1...HEAD
[2.0.1]: https://github.com/thegamecracks/pi-programmatic-prompt/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/thegamecracks/pi-programmatic-prompt/compare/v1.0.0...v2.0.0
[1.0.0]: https://github.com/thegamecracks/pi-programmatic-prompt/releases/tag/v1.0.0
