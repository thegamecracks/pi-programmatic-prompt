/** Reference solution for the absent-section-noop task. */
export default function (snapshot: { readonly basePrompt: string }): string {
  return snapshot.basePrompt;
}
