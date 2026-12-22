# Documentation site

The docs site mirrors the repository layout and is built with Zensical. Zensical
walks every file under `docs_dir` before `exclude_docs` applies, so pointing it
at a source tree containing `node_modules`, virtualenvs, or caches makes builds
crawl. `docs_dir` is therefore `docs/_build`, a throwaway tree of symlinks to
the published files assembled by `scripts/docs.sh`. The tree mirrors the
repository layout, so the project README is the site home and relative links
between pages keep working.

TypeDoc generates the TypeScript API reference into the staged tree from source
docstrings and the package entry points in `typedoc.json`. Generated API pages
aren't committed; the docs script rebuilds them on every run.

## Prerequisites

Install both toolchains once:

```sh
bun install
uv sync --locked --group dev
```

## Commands

```sh
scripts/docs.sh build                    # build into site/
scripts/docs.sh build --clean --strict   # what CI runs
scripts/docs.sh serve                    # preview; rerun to rebuild API docs
```

Zensical serves the site locally after TypeDoc generates the API pages. Rerun
the script after changing Markdown or TypeScript docstrings so both the staged
tree and the generated API reference stay current.

## Adding pages and entry points

Place new user-facing pages in the matching Diátaxis directory under `docs/`:
`tutorials/`, `how-to/`, `reference/`, or `explanation/`. Contributor and agent
pages live in `docs/contributing/`. User-facing pages describe the Pi-installed
workflow on Node; put checkout-only workflow such as Bun tooling, the CLI, and
fixture capture under `docs/contributing/`.

When you add a page, add it to `nav` and the
`[project.plugins.llmstxt.sections]` entries in `zensical.toml`. If the page
lives outside the published globs in `scripts/docs.sh`, add it there too.

When you add a TypeDoc entry point, update `typedoc.json`, the generated API
paths in `scripts/docs.sh`, `nav`, and the `llmstxt` sections. CI builds docs
with `--strict`, so pages missing from the site navigation or broken links fail
the build.

## Continuous integration

`.github/workflows/docs.yml` runs `scripts/docs.sh build --clean --strict` on
pull requests and pushes to `main` when docs, source, configuration, or build
files change. Pushes to `main` deploy `site/` to GitHub Pages.
