import { check, type CheckResult, type EvalContext } from "../../verifier/harness.ts";

/**
 * Verify the preserve-existing-spec task.
 *
 * @param ctx Resolved snapshot and prompt context.
 * @returns Behavioral checks for this task.
 */
export default function assertions(ctx: EvalContext): CheckResult[] {
  const prompt = ctx.prompt ?? "";

  return [
    check(
      "removes the docs section",
      !/<docs>/i.test(prompt) && !prompt.includes("Pi documentation is long and verbose."),
    ),
    check(
      "removes the addendum section",
      !/<addendum>/i.test(prompt) && !prompt.includes("Keep changes focused."),
    ),
    check(
      "preserves existing custom behavior",
      prompt.includes("CUSTOM-SENTINEL: existing behavior must be preserved."),
    ),
    check(
      "preserves unrelated sections",
      ["- read: Read a file.", "- bash: Run a command.", "- Be concise.", "review", "deploy"].every(
        (text) => prompt.includes(text),
      ),
    ),
  ];
}
