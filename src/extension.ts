/** Pi extension adapter that authors the system prompt through `before_agent_start`. */
import { type ExtensionAPI, getAgentDir } from "@earendil-works/pi-coding-agent";

import { createPromptSession } from "./prompt-session.ts";
import { createPromptSnapshot } from "./prompt-snapshot.ts";

/**
 * Pi extension factory. On each `before_agent_start`, snapshots the chained prompt and asks a
 * per-runtime session for the fixed session prompt, notifying once on spec failure.
 *
 * @param pi Pi extension API used to register the `before_agent_start` handler.
 */
export default function programmaticPromptExtension(pi: ExtensionAPI): void {
  const agentDir = getAgentDir();
  const session = createPromptSession();

  pi.on("before_agent_start", async (event, ctx) => {
    const snapshot = createPromptSnapshot({
      basePrompt: event.systemPrompt,
      options: event.systemPromptOptions,
      agentDir,
    });
    const resolution = await session.resolveSessionPrompt(snapshot);

    if (resolution.error) {
      ctx.ui.notify(
        `programmatic-prompt failed: ${resolution.error.message} Fix the spec and run /reload.`,
        "error",
      );
    }

    if (resolution.prompt === undefined) {
      return undefined;
    }

    return { systemPrompt: resolution.prompt };
  });
}
