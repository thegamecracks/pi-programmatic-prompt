/** Seeded spec with unrelated custom behavior that must survive the edit. */
export default function (snapshot: { readonly basePrompt: string }): string {
  const withoutDocs = snapshot.basePrompt.replace(/\n?<docs>[\s\S]*?<\/docs>\n?/g, "\n");
  return `${withoutDocs.trim()}\n\nCUSTOM-SENTINEL: existing behavior must be preserved.`;
}
