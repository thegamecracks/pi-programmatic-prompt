# Development

Set up the repository, run the checks, and build the documentation site. You'll
need Bun 1.5+.

## Install dependencies

```sh
bun install
```

## Run tests and checks

```sh
bun test
bun run check   # native bun check typechecker against tsconfig.json
bun run fmt     # writes formatting
bun run fmt:check
bun run lint
```

`bun test` runs the unit and integration tests. The CLI integration tests spawn
`bun src/cli.ts` against temporary Pi agent directories with an intercepted
transport, so they run without network access. For the command syntax, see the
[prompt CLI reference](cli.md).

Run the full `bun test` when you need a coverage result. Filtered runs such as
`bun test tests/cli.test.ts` still apply the global coverage threshold and can
exit 1 even when every selected test passed. `bun:test` in Bun 1.5 exposes
`afterAll`, not `after`; use `afterAll` for temp-directory cleanup.

The example spec lives as a fenced code block in
`docs/examples/programmatic-prompt.md`, and the CLI test reads the snapshot
fixture from `tests/fixtures/snapshot.json`. Keep both valid when editing the
example.

`bun check` is Bun's native TypeScript typechecker, run with `-p tsconfig.json`.
`tsconfig.json` extends both `@tsconfig/bun` and `@tsconfig/strictest`, so
strict flags such as `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`
are on. `bun check` fails with TS18003 when the project has no TypeScript
inputs, so keep at least `src/extension.ts` in the tsconfig include set.

`bun fmt` and `bun lint` are Bun's native formatter and linter.
[`bunfig.toml`](https://bun.com/docs/runtime/bunfig.md) configures the
formatter, linter, test coverage, and install policy. `bun lint` loads
`eslint-plugin-jsdoc` from `bunfig.toml` and requires JSDoc on modules,
declarations, interfaces and their fields, and top-level constants in source and
examples, including `@param`, `@returns`, and `@throws` tags where TypeDoc
records them; tests are exempt.

Use `bun run fmt:check` in hooks and CI so formatting gets verified without
rewriting files.

## Run the pre-commit hook

Install the git hook once in a fresh clone:

```sh
prek install
```

Run every hook manually with:

```sh
prek run --all-files
```

The hooks run Bun install, typecheck, format check, lint, and tests, plus an
offline `lychee` link check. `lychee.toml` disables network access.

Pre-commit stashes unstaged changes and runs the checks against the staged tree.
Because tests enforce full coverage, keep a change's source and tests in the
same commit. Splitting them makes the coverage check fail on an otherwise valid
change.

## Try a local checkout in Pi

From the directory that contains your `pi-programmatic-prompt` checkout, run:

```sh
pi install ./pi-programmatic-prompt
```

To try a checkout once without installing it, pass it to Pi with `-e`:

```sh
pi -e ./pi-programmatic-prompt
```

The `-e` path skips the package discovery and reload lifecycle that `pi install`
uses. Use package discovery for normal work and keep `-e` for short experiments.

## Update the changelog

Add notable user-facing changes under `## [Unreleased]` in `CHANGELOG.md`. Keep
each changelog entry on a single line because GitHub release notes render line
breaks literally; Bun's formatter skips `CHANGELOG.md` for that reason.

## Cut a release

Releases are tag-driven and use the changelog entry as the GitHub release notes.
From a clean checkout with hooks installed, run:

```sh
bun scripts/release.ts 2.1.0
bun scripts/release.ts minor   # major, minor, or patch
```

The script accepts an explicit semver version or `major`/`minor`/`patch`.
Prereleases use explicit versions with `-alpha.N`, `-beta.N`, or `-rc.N` tags,
such as `3.0.0-rc.1`. It requires entries under `## [Unreleased]` and an
existing `[Unreleased]` comparison link.

Before committing and tagging `vX.Y.Z`, the script syncs `package.json`,
`pyproject.toml`, `uv.lock`, pinned package versions in the docs, and the
changelog heading and comparison links. The commit message is
`build: bump version to vX.Y.Z`. It never pushes; push the branch and tag
explicitly:

```sh
git push origin main v2.1.0
```

Pushing a release tag triggers `.github/workflows/release.yml`, which validates
the changelog entry, verifies the tag matches `package.json`, stages the npm
publish, and creates or updates the GitHub release with the changelog entry.

## Build the documentation site

Install the Python toolchain once in addition to Bun:

```sh
uv sync --locked --group dev
```

Build, validate, or preview:

```sh
./scripts/docs.sh build
./scripts/docs.sh build --clean --strict   # what CI runs
./scripts/docs.sh serve
```

Rerun the script after changing Markdown or TypeScript docstrings so the staged
tree and generated API reference stay current. See the
[documentation site guide](zensical.md) for how pages are published and how to
add one.
