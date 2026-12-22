# Customize prompt sections

Rewrite the chained prompt in a spec by splitting or replacing its named tag
blocks, or by rebuilding a section from structured snapshot options.

We recommend having your Pi agent write these changes from your requirements.
See [Set up a prompt spec with your agent](setup-with-agent.md) for the request
template, and the [example spec](../examples/programmatic-prompt.ts) for a
working reference.

## Start from the example spec

The docs include
[`examples/programmatic-prompt.ts`](../examples/programmatic-prompt.ts), which
demonstrates three changes against the example fixture:

- removes the `<docs>` block;
- moves `<addendum>` before `<rules>`;
- rebuilds `<available_skills>` from `snapshot.options.skills`.

Copy that file to `<agent-dir>/programmatic-prompt.ts` and adjust it, or borrow
its `takeTag()` helper for your own spec.

## Remove or reorder a tag block

Parse a tag out of `snapshot.basePrompt` and decide where it goes in the
returned string. The example helper matches the first block for a tag:

```ts
function takeTag(
  prompt: string,
  tag: string,
): { block: string; prompt: string } {
  const pattern = new RegExp(`\\n?<${tag}>[\\s\\S]*?<\\/${tag}>`, "g");
  const match = prompt.match(pattern)?.[0] ?? "";
  return { block: match.trim(), prompt: prompt.replace(pattern, "") };
}
```

Remove the block from the working string, then join the remaining pieces in the
order you want.

## Rebuild a section from structured options

When Pi already provides structured data, read it from `snapshot.options`
instead of parsing text. For example, build `<available_skills>` from the skill
list:

```ts
const rebuiltSkills = snapshot.options.skills
  .map((skill) => `- ${skill.name}: ${skill.description}`)
  .join("\n");
const skillsBlock = rebuiltSkills
  ? `<available_skills>\n${rebuiltSkills}\n</available_skills>`
  : "";
```

Omit the block when the resulting string is empty so no empty tag remains.

## Check the result before reloading

Run `/programmatic-prompt check` or `/programmatic-prompt echo` in Pi to preview
the latest spec without changing the session prompt. Check the printed prompt
for stray blank regions or leftover tags, then run `/reload` to apply it. See
[Check a prompt spec live](capture-and-check-live-prompt.md).

For the options available to a spec, see the
[prompt snapshot reference](../reference/prompt-snapshot.md).
