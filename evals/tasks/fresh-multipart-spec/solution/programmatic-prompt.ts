/** Reference solution for the fresh multi-part spec task. */
export default function (snapshot: { readonly basePrompt: string }): string {
  const withoutDocs = snapshot.basePrompt.replace(/\n?<docs>[\s\S]*?<\/docs>\n?/g, "\n");
  const withoutLocations = withoutDocs.replace(/[ \t]*<location>[\s\S]*?<\/location>\n?/g, "");
  const updatedSkills = withoutLocations.replace(
    "Use the read tool to load a skill's file when the task matches its description.",
    "Use the skill tool to load a skill's file when the task matches its description, then resolve relative paths against the skill's base directory and use the read tool with absolute paths for the rest of the skill's files.",
  );
  return updatedSkills.trim();
}
