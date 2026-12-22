# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Mermaid diagrams in the README and documentation explain the prompt lifecycle,
  return contract, and live preview workflow.
- `/programmatic-prompt build [request]` sends the agent a workflow prompt
  backed by the installed package's local docs for authoring and verifying the
  prompt spec.
- `/programmatic-prompt` argument completion suggests `check`, `echo`, and
  `build` with descriptions.
- Harbor eval tasks under `evals/` exercise the `/programmatic-prompt build`
  kickoff against snapshot fixtures, with oracle-validated reference specs,
  semantic assertions, and protected-file guardrails.

## [1.0.0] - 2026-12-21

This is the first release of @thegamecracks/pi-programmatic-prompt! 🎉
