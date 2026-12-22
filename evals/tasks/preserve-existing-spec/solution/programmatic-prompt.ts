/** Reference solution for the preserve-existing-spec task. */
export default function (snapshot: { readonly basePrompt: string }): string {
  let prompt = snapshot.basePrompt.replace(/\n?<docs>[\s\S]*?<\/docs>\n?/g, "\n");
  prompt = prompt.replace(/\n?<addendum>[\s\S]*?<\/addendum>\n?/g, "\n");
  return `${prompt.trim()}\n\nCUSTOM-SENTINEL: existing behavior must be preserved.`;
}
