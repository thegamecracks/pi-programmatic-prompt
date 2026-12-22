/** Registers the build-session tool that previews the latest prompt spec from disk. */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

import { type ActivePromptState, previewPrompt, type PreviewSession } from "./prompt-preview.ts";
import { promptSpecPath } from "./prompt-session.ts";
import type { PromptSnapshot } from "./prompt-snapshot.ts";

/** Name of the dynamically registered prompt-preview tool. */
export const SHOW_PROMPT_TOOL_NAME = "show_programmatic_prompt";

/** Snapshot and active-prompt state required by the build preview tool. */
export interface BuildToolHooks {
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

/**
 * Format the active-session comparison for the build tool result.
 *
 * @param session Structured comparison from the preview.
 * @returns Model-facing session comparison text.
 */
function formatSessionComparison(session: PreviewSession): string {
  if (session.kind === "matches") return "matches the active session prompt";
  if (session.kind === "differs") return "differs from the active session prompt";
  return "not resolved yet";
}

/**
 * Create an idempotent activator that registers `show_programmatic_prompt` on the extension API.
 *
 * @param pi Pi extension API used to register the tool.
 * @param hooks Snapshot and active-prompt state used by each preview call.
 * @param agentDir Pi agent config directory used for the pre-turn error path.
 * @returns An activator that registers the tool at most once per extension runtime.
 */
export function createBuildToolActivator(
  pi: ExtensionAPI,
  hooks: BuildToolHooks,
  agentDir: string,
): () => void {
  let registered = false;
  return () => {
    if (registered) return;
    registered = true;

    pi.registerTool({
      name: SHOW_PROMPT_TOOL_NAME,
      label: "Show Programmatic Prompt",
      description:
        "Preview the latest programmatic prompt spec from disk, including its resolution status and whether it matches the active session prompt.",
      parameters: Type.Object({}),
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
      executionMode: "sequential",
      async execute() {
        const snapshot = hooks.getLatestSnapshot();
        if (snapshot === undefined) {
          const specPath = promptSpecPath(agentDir);
          return {
            content: [
              {
                type: "text" as const,
                text: `Spec: ${specPath}\nResolution error: cannot preview before the first turn; no prompt snapshot has been captured yet.`,
              },
            ],
            details: {},
            isError: true,
          };
        }

        const preview = await previewPrompt({
          snapshot,
          active: hooks.getActivePrompt(),
        });

        if (preview.status.kind === "error") {
          return {
            content: [
              {
                type: "text" as const,
                text: `Spec: ${preview.specPath}\nResolution error: ${preview.status.error.message}`,
              },
            ],
            details: {},
            isError: true,
          };
        }

        const status =
          preview.status.kind === "authored"
            ? "authored prompt"
            : preview.status.reason === "missing-spec"
              ? "no override (missing spec)"
              : "no override (pass-through)";

        return {
          content: [
            {
              type: "text" as const,
              text: [
                `Spec: ${preview.specPath}`,
                `Status: ${status}`,
                `Session: ${formatSessionComparison(preview.session)}`,
                "Prompt:",
                preview.prompt,
              ].join("\n"),
            },
          ],
          details: {},
        };
      },
    });
  };
}
