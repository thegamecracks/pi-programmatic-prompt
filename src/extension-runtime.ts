/** Per-runtime prompt snapshot and fixed session-prompt state for the extension adapter. */
import type { BeforeAgentStartEvent, ExtensionContext } from "@earendil-works/pi-coding-agent";

import { writeCapturedSnapshot } from "./capture.ts";
import type { ActivePromptState } from "./prompt-preview.ts";
import { createPromptSession } from "./prompt-session.ts";
import { createPromptSnapshot, type PromptSnapshot } from "./prompt-snapshot.ts";

/** Snapshot and active-prompt state exposed by one extension runtime. */
export interface PromptRuntimeHooks {
  /**
   * Latest pre-spec snapshot from `before_agent_start`, or undefined before the first turn.
   *
   * @returns The latest runtime snapshot, if any.
   */
  getLatestSnapshot(): PromptSnapshot | undefined;
  /**
   * Prompt currently fixed on this extension runtime, or undefined before resolution.
   *
   * @returns The active session prompt state.
   */
  getActivePrompt(): ActivePromptState;
}

/** Per-runtime state and prompt resolution used by extension adapters. */
export interface PromptRuntime {
  /** State views shared with the slash command and build preview tool. */
  readonly hooks: PromptRuntimeHooks;
  /**
   * Capture a snapshot, resolve the fixed session prompt, and report spec failures once.
   *
   * @param event Prompt inputs captured by Pi before the agent starts.
   * @param ctx Extension context used to notify the user about spec failures.
   * @returns The system prompt override, or undefined when the base prompt passes through.
   */
  beforeAgentStart(
    event: Pick<BeforeAgentStartEvent, "systemPrompt" | "systemPromptOptions">,
    ctx: Pick<ExtensionContext, "ui">,
  ): Promise<{ systemPrompt: string } | undefined>;
}

/**
 * Create the runtime state that fixes one prompt for the lifetime of an extension runtime.
 *
 * @param agentDir Pi agent config directory used to resolve the spec path.
 * @returns Runtime hooks and the `before_agent_start` resolution handler.
 */
export function createPromptRuntime(agentDir: string): PromptRuntime {
  const session = createPromptSession();
  let latestSnapshot: PromptSnapshot | undefined;
  let activePrompt: string | undefined;

  return {
    hooks: {
      getLatestSnapshot: () => latestSnapshot,
      getActivePrompt: () =>
        activePrompt === undefined ? { resolved: false } : { resolved: true, prompt: activePrompt },
    },
    async beforeAgentStart(event, ctx) {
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
    },
  };
}
