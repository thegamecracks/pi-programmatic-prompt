/** Reference solution for the rebuild-skills-structured task. */
export default function (snapshot: {
  readonly basePrompt: string;
  readonly options: {
    readonly skills: readonly { readonly name: string; readonly description: string }[];
  };
}): string {
  const withoutDocs = snapshot.basePrompt.replace(/\n?<docs>[\s\S]*?<\/docs>\n?/g, "\n");
  const entries = snapshot.options.skills
    .map(
      (skill) =>
        `  <skill>\n    <name>${skill.name}</name>\n    <description>${skill.description}</description>\n  </skill>`,
    )
    .join("\n");
  const skillsBlock = entries ? `<available_skills>\n${entries}\n</available_skills>` : "";
  return withoutDocs.replace(/<available_skills>[\s\S]*?<\/available_skills>/, skillsBlock).trim();
}
