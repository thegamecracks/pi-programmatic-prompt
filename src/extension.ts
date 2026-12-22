/** Pi extension adapter that authors the system prompt through `before_agent_start`. */
import { type ExtensionAPI, getAgentDir } from "@earendil-works/pi-coding-agent";

import { createBuildToolActivator } from "./build-tool.ts";
import { registerProgrammaticPromptCommand } from "./extension-commands.ts";
import { createPromptRuntime } from "./extension-runtime.ts";

/** Options controlling extra startup behavior for an extension runtime. */
export interface ProgrammaticPromptExtensionOptions {
  /** Register `show_programmatic_prompt` at startup for eval build sessions. */
  readonly activateBuildTool?: boolean;
}

/**
 * Create a Pi extension factory. On each `before_agent_start`, snapshots the chained prompt and
 * asks a per-runtime session for the fixed session prompt, notifying once on spec failure.
 *
 * @param options Optional startup behavior used by eval adapters.
 * @returns Pi extension factory with command-gated build tool registration by default.
 */
export function createProgrammaticPromptExtension(
  options: ProgrammaticPromptExtensionOptions = {},
): (pi: ExtensionAPI) => void {
  return function programmaticPromptExtension(pi: ExtensionAPI): void {
    const agentDir = getAgentDir();
    const runtime = createPromptRuntime(agentDir);
    const activateBuildTool = createBuildToolActivator(pi, runtime.hooks, agentDir);

    if (options.activateBuildTool === true) {
      activateBuildTool();
    }

    registerProgrammaticPromptCommand(pi, runtime.hooks, agentDir, { activateBuildTool });
    pi.on("before_agent_start", (event, ctx) => runtime.beforeAgentStart(event, ctx));
  };
}

export default createProgrammaticPromptExtension();
