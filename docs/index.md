# Documentation

This site mirrors the repository layout and lives alongside the code so docs
stay close to the implementation. GitHub remains the source of truth.

## Start here

- [Project overview](../README.md) — what the package does, its behavior, and
  how to install and run it.
- [Glossary](../GLOSSARY.md) — canonical terms for the prompt spec, snapshot,
  and lifecycle.
- [Architecture decisions](adr/0001-runtime-fixed-prompt-at-extension-layer.md)
  — why the prompt is authored at the extension layer and fixed per runtime.

## Guides

- [Documentation site](zensical.md) — local builds, previews, and TypeDoc API
  reference generation.
- [Agent implementation notes](agent-notes.md) — failure modes and harness
  details for the resolver, extension, CLI, and tests.

The **API reference** section is generated during the docs build from source
docstrings and the package's public entry points.

## Working in the repo

- [Agent instructions](../AGENTS.md)
