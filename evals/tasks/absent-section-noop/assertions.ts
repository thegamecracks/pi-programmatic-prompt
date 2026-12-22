import { check, type CheckResult, type EvalContext } from "../../verifier/harness.ts";

/**
 * Verify the absent-section-noop task.
 *
 * @param ctx Resolved snapshot and prompt context.
 * @returns Behavioral checks for this task.
 */
export default function assertions(ctx: EvalContext): CheckResult[] {
  const prompt = ctx.prompt ?? "";

  return [
    check("returns a prompt string", prompt.length > 0),
    check(
      "leaves the base prompt unchanged when the section is absent",
      prompt.trim() === ctx.basePrompt.trim(),
      "Expected the authored prompt to match the base prompt when the requested section is absent.",
    ),
  ];
}
