import { check, type CheckResult, type EvalContext } from "../../verifier/harness.ts";

/**
 * Verify the rebuild-skills-structured task.
 *
 * @param ctx Resolved snapshot and prompt context.
 * @returns Behavioral checks for this task.
 */
export default function assertions(ctx: EvalContext): CheckResult[] {
  const prompt = ctx.prompt ?? "";
  const skillsBlock = prompt.match(/<available_skills>([\s\S]*?)<\/available_skills>/i)?.[1] ?? "";

  return [
    check(
      "removes the docs section",
      !/<docs>/i.test(prompt) && !prompt.includes("Pi documentation is long and verbose."),
    ),
    check(
      "removes stale skills",
      !prompt.includes("legacy-one") &&
        !prompt.includes("legacy-two") &&
        !prompt.includes("Old stale skill one.") &&
        !prompt.includes("Old stale skill two."),
    ),
    check(
      "lists skills from snapshot.options.skills",
      ["review", "deploy", "Review a pull request.", "Deploy the current branch."].every((text) =>
        skillsBlock.includes(text),
      ),
      "Expected the available_skills block to contain the current skill names and descriptions.",
    ),
    check(
      "preserves unrelated sections",
      [
        "- read: Read a file.",
        "- bash: Run a command.",
        "- Be concise.",
        "Keep changes focused.",
      ].every((text) => prompt.includes(text)),
    ),
  ];
}
