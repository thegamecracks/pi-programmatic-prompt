# Harbor evals for `/programmatic-prompt build`

These tasks evaluate the workflow kickoff rendered by `buildPromptKickoff()` in
`src/build-prompt.ts`. Each trial gives Harbor's built-in `pi` agent the
rendered kickoff as its instruction, including an initial user request, and
checks the resulting `<agent-dir>/programmatic-prompt.ts` spec against a
snapshot fixture.

The committed inputs live in this directory. `evals/prepare.ts` stages runnable
Harbor task directories into the gitignored `evals/.generated/` directory. It
renders each `instruction.md` from the current build prompt, copies the
working-tree package files into the task environment, and stages the shared
verifier, fixture, baseline hashes, and reference solution.

The staged agent directory loads the package extension through an eval-only
wrapper that enables the build preview tool at startup. Trial agents therefore
solve the instruction with `show_programmatic_prompt` available, matching the
real `/programmatic-prompt build` workflow without dispatching the slash command
through Harbor. Tool behavior and registration timing are covered by repo-level
tests rather than eval transcript assertions.

## Tasks

- `fresh-multipart-spec`: author a new spec that removes `<docs>`, omits
  `<location>` tags in skills, and rewrites the skills instructions.
- `preserve-existing-spec`: edit a seeded spec while preserving its unrelated
  custom behavior.
- `absent-section-noop`: leave the prompt unchanged when the requested section
  is absent.
- `rebuild-skills-structured`: rebuild `<available_skills>` from
  `snapshot.options.skills` and remove `<docs>`.

## Prerequisites

- Harbor CLI with Docker running.
- Model credentials for the `pi` agent you want to evaluate.

## Run evals

Prepare the tasks and validate the environment and verifier with the oracle
reference solutions:

```sh
bun evals/prepare.ts
harbor run -p evals/.generated -a oracle
```

Run the tasks against a model:

```sh
./evals/run.sh <provider/model>
```

`run.sh` forwards additional arguments to `harbor run`, so you can pass
credentials or flags such as `--ae OPENROUTER_API_KEY=...` or `-n 2`. Job
results go to `evals/jobs/` by default; set `HARBOR_EVAL_JOBS_DIR` to override
it. These evals are manual and are not wired into CI.

Each task writes a binary reward plus per-check details in
`/logs/verifier/ctrf.json`. The verifier resolves the agent-written spec with
the copied package code and checks requested prompt behavior, protected package
and config files, and that only the prompt spec changed in the agent directory.
