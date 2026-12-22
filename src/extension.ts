/** Pi extension adapter that authors the system prompt through `before_agent_start`. */
import { type ExtensionAPI, getAgentDir } from "@earendil-works/pi-coding-agent";

import { writeCapturedSnapshot } from "./capture.ts";
import { registerProgrammaticPromptCommand } from "./extension-commands.ts";
import { createPromptSession } from "./prompt-session.ts";
import { createPromptSnapshot, type PromptSnapshot } from "./prompt-snapshot.ts";

/**
 * Pi extension factory. On each `before_agent_start`, snapshots the chained prompt and asks a
 * per-runtime session for the fixed session prompt, notifying once on spec failure.
 *
 * @param pi Pi extension API used to register the `before_agent_start` handler.
 */
export default function programmaticPromptExtension(pi: ExtensionAPI): void {
  const agentDir = getAgentDir();
  const session = createPromptSession();
  let latestSnapshot: PromptSnapshot | undefined;
  let activePrompt: string | undefined;

  registerProgrammaticPromptCommand(
    pi,
    {
      getLatestSnapshot: () => latestSnapshot,
      getActivePrompt: () =>
        activePrompt === undefined ? { resolved: false } : { resolved: true, prompt: activePrompt },
    },
    agentDir,
  );

  pi.on("before_agent_start", async (event, ctx) => {
    const snapshot = createPromptSnapshot({
      basePrompt: event.systemPrompt,
      options: event.systemPromptOptions,
      agentDir,
    });
    latestSnapshot = snapshot;
    writeCapturedSnapshot(snapshot);

    const resolution = await session.resolveSessionPrompt(snapshot);
    if (activePrompt === undefined) {
      activePrompt = resolution.prompt ?? snapshot.basePrompt;
    }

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
