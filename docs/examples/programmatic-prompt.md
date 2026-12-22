# Example prompt spec

Complete prompt spec used by the [example snapshot fixture](snapshot.md). Copy
it to `<agent-dir>/programmatic-prompt.ts` and adjust it.

```ts
/**
 * Example prompt spec and snapshot fixture showing how to author a prompt from
 * structured options.
 */
import type { PromptSnapshot } from "../../src/index.ts";

/**
 * Remove the first `<tag>...</tag>` block from `prompt`, returning the trimmed
 * block and remaining prompt. When the tag is absent, the block is empty and
 * the prompt is unchanged.
 *
 * @param prompt Prompt text to search.
 * @param tag Tag name without angle brackets.
 * @returns The trimmed tag block and the prompt with that block removed.
 */
function takeTag(
  prompt: string,
  tag: string,
): { block: string; prompt: string } {
  const pattern = new RegExp(`\\n?<${tag}>[\\s\\S]*?<\\/${tag}>`, "g");
  const match = prompt.match(pattern)?.[0] ?? "";
  return { block: match.trim(), prompt: prompt.replace(pattern, "") };
}

/**
 * Drop the docs block, move addendum before rules, and rebuild the
 * available_skills block from `snapshot.options.skills`.
 *
 * @param snapshot Prompt snapshot with the base prompt and structured options.
 * @returns The rewritten system prompt.
 */
export default function (snapshot: PromptSnapshot): string {
  let prompt = snapshot.basePrompt;

  const docs = takeTag(prompt, "docs");
  prompt = docs.prompt;

  const rules = takeTag(prompt, "rules");
  prompt = rules.prompt;

  const addendum = takeTag(prompt, "addendum");
  prompt = addendum.prompt;

  const skills = takeTag(prompt, "available_skills");
  prompt = skills.prompt;

  const rebuiltSkills = snapshot.options.skills
    .map((skill) => `- ${skill.name}: ${skill.description}`)
    .join("\n");
  const skillsBlock = rebuiltSkills
    ? `<available_skills>\n${rebuiltSkills}\n</available_skills>`
    : "";

  return [prompt.trim(), addendum.block, rules.block, skillsBlock]
    .filter((block) => block.length > 0)
    .join("\n\n");
}
```
