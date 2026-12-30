/** Per-runtime prompt snapshot and fixed session-prompt state for the extension adapter. */
import type {
  BeforeAgentStartEvent,
  ContextWithSystemEvent,
  ExtensionContext,
} from "@earendil-works/pi-coding-agent";

import { writeCapturedSnapshot } from "./capture.ts";
import type { ActivePromptState } from "./prompt-preview.ts";
import { createPromptSession } from "./prompt-session.ts";
import { createPromptSnapshot, type PromptSnapshot } from "./prompt-snapshot.ts";

/** Full request transcript carried by a `context_with_system` event. */
type TranscriptMessages = ContextWithSystemEvent["messages"];
/** One message in a request transcript. */
type TranscriptMessage = TranscriptMessages[number];
/** System message carrying prompt or tool patches in a transcript. */
type SystemMessage = Extract<TranscriptMessage, { role: "system" }>;
/** Tool declaration carried by a system message. */
type SystemTool = NonNullable<SystemMessage["toolsAdded"]>[number];

/**
 * Replay transcript tool additions and removals to resolve the current tool loadout.
 *
 * @param messages Full request transcript including system messages.
 * @returns The declaration of each tool active at the end of the transcript.
 */
function collectCurrentTools(messages: TranscriptMessages): SystemTool[] {
  const tools = new Map<string, SystemTool>();
  for (const message of messages) {
    if (message.role !== "system") continue;
    for (const removed of message.toolsRemoved ?? []) tools.delete(removed.name);
    for (const added of message.toolsAdded ?? []) tools.set(added.name, added);
  }
  return [...tools.values()];
}

/**
 * Rewrite a request transcript in place so its leading system message carries the authored session
 * prompt and the current tools. Later system patches are cleared because Pi's forced-prompt
 * projection removes them from the live request. Mutating the existing message objects keeps
 * shallow transcript snapshots taken by other request-time handlers consistent with the request.
 *
 * @param messages Full request transcript whose leading system message is replaced.
 * @param prompt Fixed authored session prompt for the runtime.
 */
function synchronizeTranscriptPrompt(messages: TranscriptMessages, prompt: string): void {
  const leading = messages[0];
  if (leading?.role !== "system") return;

  const tools = collectCurrentTools(messages);
  leading.content = prompt;
  delete leading.sections;
  delete leading.toolsRemoved;
  if (tools.length > 0) {
    leading.toolsAdded = tools;
  } else {
    delete leading.toolsAdded;
  }

  for (const message of messages.slice(1)) {
    if (message.role !== "system") continue;
    message.content = "";
    delete message.sections;
    delete message.toolsAdded;
    delete message.toolsRemoved;
  }
}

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
  /**
   * Mirror the fixed authored prompt into the request transcript before Pi sends it, so request
   * observers such as compaction extensions that replay the transcript see the same system prompt
   * as the provider payload.
   *
   * @param event Request-time transcript event modified in place.
   */
  contextWithSystem(event: Pick<ContextWithSystemEvent, "messages">): void;
}

/**
 * Create the runtime state that fixes one prompt for the lifetime of an extension runtime.
 *
 * @param agentDir Pi agent config directory used to resolve the spec path.
 * @returns Runtime hooks and the `before_agent_start` and `context_with_system` handlers.
 */
export function createPromptRuntime(agentDir: string): PromptRuntime {
  const session = createPromptSession();
  let latestSnapshot: PromptSnapshot | undefined;
  let activePrompt: string | undefined;
  let activeOverride: string | undefined;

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
      activeOverride ??= resolution.prompt;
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
    contextWithSystem(event) {
      if (activeOverride === undefined) return;
      synchronizeTranscriptPrompt(event.messages, activeOverride);
    },
  };
}
