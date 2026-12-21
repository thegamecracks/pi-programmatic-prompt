import { join } from "node:path";
import {
  getAgentDir,
  type ExtensionAPI,
} from "@earendil-works/pi-coding-agent";

import { createPromptSession, createPromptSnapshot } from "./prompt-session.ts";

const SPEC_FILENAME = "programmatic-prompt.ts";

export default function programmaticPromptExtension(pi: ExtensionAPI): void {
  const agentDir = getAgentDir();
  const specPath = join(agentDir, SPEC_FILENAME);
  const session = createPromptSession({ specPath });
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
        `programmatic-prompt failed: ${resolution.error.message} Fix ${specPath} and run /reload.`,
        "error",
      );
    }

    return { systemPrompt: resolution.prompt };
  });
}
