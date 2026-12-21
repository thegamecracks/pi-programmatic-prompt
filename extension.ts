import { type ExtensionAPI, getAgentDir } from "@earendil-works/pi-coding-agent";

import { createPromptSession } from "./prompt-session.ts";
import { createPromptSnapshot } from "./prompt-snapshot.ts";

export default function programmaticPromptExtension(pi: ExtensionAPI): void {
  const agentDir = getAgentDir();
  const session = createPromptSession();
  let notifiedError = false;

  pi.on("before_agent_start", async (event, ctx) => {
    const snapshot = createPromptSnapshot({
      basePrompt: event.systemPrompt,
      options: event.systemPromptOptions,
      agentDir,
    });
    const resolution = await session.resolve(snapshot);

    if (resolution.source === "base") {
      return undefined;
    }

    if (resolution.error && !notifiedError) {
      notifiedError = true;
      ctx.ui.notify(
        `programmatic-prompt failed: ${resolution.error.message} Fix the spec and run /reload.`,
        "error",
      );
    }

    return { systemPrompt: resolution.prompt };
  });
}
