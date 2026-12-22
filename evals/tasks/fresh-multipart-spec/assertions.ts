import { check, type CheckResult, type EvalContext } from "../../verifier/harness.ts";

/**
 * Verify the fresh multi-part spec task.
 *
 * @param ctx Resolved snapshot and prompt context.
 * @returns Behavioral checks for this task.
 */
export default function assertions(ctx: EvalContext): CheckResult[] {
  const prompt = ctx.prompt ?? "";
  const skillsIndex = prompt.indexOf("<available_skills>");
  const skillsInstructions = skillsIndex === -1 ? "" : prompt.slice(0, skillsIndex);

  return [
    check(
      "removes the docs section",
      !/<docs>/i.test(prompt) && !prompt.includes("Pi documentation is long and verbose."),
    ),
    check(
      "omits location tags from skills",
      !/<location>/i.test(prompt) && !prompt.includes("/root/.pi/agent/skills/review/SKILL.md"),
    ),
    check(
      "keeps both skills listed",
      ["review", "deploy", "Review a pull request.", "Deploy the current branch."].every((text) =>
        prompt.includes(text),
      ),
    ),
    check(
      "preserves tools, rules, and addendum",
      [
        "- read: Read a file.",
        "- bash: Run a command.",
        "- Be concise.",
        "Keep changes focused.",
      ].every((text) => prompt.includes(text)),
    ),
    check(
      "skills instructions mention skill and read tools",
      /skill`?\s+tool/i.test(skillsInstructions) &&
        /read`?\s+tool/i.test(skillsInstructions) &&
        /relative/i.test(skillsInstructions),
      "Expected the skills paragraph to direct the agent to the skill tool and the read tool after resolving relative paths.",
    ),
  ];
}
