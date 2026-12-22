/**
 * Slash command for previewing or building the latest prompt spec without applying it to the
 * session.
 */
import type {
  ExtensionAPI,
  ExtensionCommandContext,
  NormalizedBuildSystemPromptOptions,
  Theme,
} from "@earendil-works/pi-coding-agent";
import { fuzzyFilter } from "@earendil-works/pi-tui";

import { buildPromptKickoff, packageDocsRoot } from "./build-prompt.ts";
import { type ActivePromptState, previewPrompt, type PreviewSession } from "./prompt-preview.ts";
import { createPromptSnapshot, type PromptSnapshot } from "./prompt-snapshot.ts";

/** TUI-only session entry type for an expandable latest-spec preview. */
const PREVIEW_ENTRY_TYPE = "programmatic-prompt-preview";

/** Usage text shared by slash-command argument errors. */
const USAGE = "Usage: /programmatic-prompt <check|echo|build>";

/** Slash-command subcommands offered by argument autocomplete. */
const SUBCOMMANDS = [
  {
    name: "check",
    description: "Preview the latest spec and compare it with the active session prompt",
  },
  {
    name: "echo",
    description: "Preview the latest spec and show it in the transcript or send it to the agent",
  },
  {
    name: "build",
    description: "Send the agent instructions to configure the prompt spec",
  },
];

/** Snapshot and session state exposed by the extension to its slash command. */
export interface CommandHooks {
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

/** Optional collaborators for the slash command registration. */
export interface ProgrammaticPromptCommandOptions {
  /** Local package documentation directory used by the build workflow. */
  readonly docsRoot?: string;
  /** Activator that registers the build preview tool after validation succeeds. */
  readonly activateBuildTool?: () => void;
}

/** Data rendered by the latest-spec preview entry. */
interface PreviewEntryData {
  /** Prompt text shown when the entry is expanded. */
  readonly content: string;
}

/** Session entry shape consumed by the latest-spec preview renderer. */
interface PreviewEntry {
  /** Prompt text stored by the echo command. */
  readonly data?: unknown;
}

/** Render options consumed by the latest-spec preview renderer. */
interface PreviewRenderOptions {
  /** Whether the entry body is expanded. */
  readonly expanded: boolean;
}

/** Minimal TUI component returned by the latest-spec preview renderer. */
interface PreviewComponent {
  /**
   * Render the entry for a viewport width.
   *
   * @param width Current viewport width.
   * @returns Lines to draw.
   */
  render(width: number): readonly string[];
  /** Invalidate cached rendering state. */
  invalidate(): void;
}

/**
 * Read prompt text from a preview entry's persisted data.
 *
 * @param data Entry data appended by the echo command.
 * @returns The stored prompt, or an empty string when the entry is malformed.
 */
function previewContent(data: unknown): string {
  const content = (data as { content?: unknown } | undefined)?.content;
  return typeof content === "string" ? content : "";
}

/**
 * Render a collapsed preview entry with an expand hint, or the full prompt when expanded.
 *
 * @param entry Session entry carrying the prompt text.
 * @param options Render state controlling whether the body is shown.
 * @param theme Active Pi theme used for the header styling.
 * @returns A minimal TUI component for the entry.
 */
function renderPreviewEntry(
  entry: PreviewEntry,
  options: PreviewRenderOptions,
  theme: Theme,
): PreviewComponent {
  const content = previewContent(entry.data);
  const lineCount = content.length === 0 ? 0 : content.split("\n").length;
  const header = options.expanded
    ? `${theme.fg("accent", theme.bold("Latest spec preview"))}${theme.fg("dim", " (Ctrl+O to collapse)")}`
    : `${theme.fg("accent", theme.bold("Latest spec preview"))}${theme.fg("dim", ` (${lineCount} lines, Ctrl+O to expand)`)}`;
  const text = options.expanded ? `${header}\n\n${content}` : header;
  return {
    render: () => text.split("\n"),
    invalidate: () => undefined,
  };
}

/**
 * Build a snapshot from the live command context before the first turn has fired.
 *
 * @param ctx Command context exposing Pi's current base prompt inputs.
 * @param agentDir Pi agent config directory used to resolve the spec path.
 * @returns A frozen snapshot representing the latest base prompt and options.
 */
function snapshotFromCommandContext(
  ctx: ExtensionCommandContext,
  agentDir: string,
): PromptSnapshot {
  // ExtensionCommandContext reports the same normalized option shape as before_agent_start,
  // but its declared parameter type is the unnormalized input.
  const options = ctx.getSystemPromptOptions() as NormalizedBuildSystemPromptOptions;
  return createPromptSnapshot({
    basePrompt: ctx.getSystemPrompt(),
    options,
    agentDir,
  });
}

/**
 * Resolve the latest spec file against the newest snapshot without touching session state.
 *
 * @param hooks Extension snapshot state.
 * @param ctx Live command context used before the first turn.
 * @param agentDir Pi agent config directory used to resolve the spec path.
 * @returns The latest snapshot and its structured preview.
 */
async function resolveLatest(hooks: CommandHooks, ctx: ExtensionCommandContext, agentDir: string) {
  const snapshot = hooks.getLatestSnapshot() ?? snapshotFromCommandContext(ctx, agentDir);
  const preview = await previewPrompt({ snapshot, active: hooks.getActivePrompt() });
  return { snapshot, preview };
}

/**
 * Describe how the preview compares to the prompt fixed on the active runtime.
 *
 * @param session Structured comparison from the preview.
 * @returns A human-readable comparison used by the check command.
 */
function formatSessionComparison(session: PreviewSession): string {
  if (session.kind === "unresolved") {
    return "not resolved yet — the next turn applies the latest spec";
  }
  return session.kind === "matches"
    ? "matches the active session prompt"
    : "differs from the active session prompt — run /reload to apply";
}

/**
 * Register the `programmatic-prompt` slash command with `check`, `echo`, and `build` subcommands.
 *
 * @param pi Pi extension API used to register the command and entry renderer.
 * @param hooks Snapshot and session state owned by the extension.
 * @param agentDir Pi agent config directory used to resolve the spec path.
 * @param options Optional docs root and build-tool activator overrides.
 */
export function registerProgrammaticPromptCommand(
  pi: ExtensionAPI,
  hooks: CommandHooks,
  agentDir: string,
  options: ProgrammaticPromptCommandOptions = {},
): void {
  const docsRoot = options.docsRoot ?? packageDocsRoot;
  pi.registerEntryRenderer<PreviewEntryData>(PREVIEW_ENTRY_TYPE, renderPreviewEntry);
  pi.registerCommand("programmatic-prompt", {
    description: "Preview or build the prompt spec (check, echo, or build [request]).",
    getArgumentCompletions: (prefix) => {
      if (/\s/.test(prefix)) return null;
      const items = fuzzyFilter(SUBCOMMANDS, prefix, (subcommand) => subcommand.name).map(
        (subcommand) => ({
          value: `${subcommand.name} `,
          label: subcommand.name,
          description: subcommand.description,
        }),
      );
      return items.length > 0 ? items : null;
    },
    handler: async (args, ctx) => {
      const [subcommand = "", ...requestParts] = args.trim().split(/\s+/).filter(Boolean);
      const request = requestParts.join(" ");
      if (subcommand !== "build" && request.length > 0) {
        ctx.ui.notify(USAGE, "error");
        return;
      }

      await ctx.waitForIdle();
      if (subcommand === "build") {
        const result = buildPromptKickoff({
          docsRoot,
          agentDir,
          ...(request.length > 0 ? { request } : {}),
        });
        if (result.missingDocs !== undefined) {
          ctx.ui.notify(
            `Programmatic prompt docs are missing: ${result.missingDocs.join(", ")}`,
            "error",
          );
          return;
        }

        options.activateBuildTool?.();
        pi.sendUserMessage(result.kickoff);
        ctx.ui.notify("Programmatic prompt build instructions sent to the agent.", "info");
        return;
      }

      const { preview } = await resolveLatest(hooks, ctx, agentDir);

      if (subcommand === "check") {
        const result =
          preview.status.kind === "error"
            ? `error: ${preview.status.error.message}`
            : preview.status.kind === "no-override"
              ? "no override (missing spec or pass-through)"
              : `authored prompt (${preview.status.prompt.length} chars)`;
        ctx.ui.notify(
          [
            "Programmatic prompt preview",
            `Spec: ${preview.specPath}`,
            `Result: ${result}`,
            `Session: ${formatSessionComparison(preview.session)}`,
          ].join("\n"),
          preview.status.kind === "error" ? "error" : "info",
        );
        return;
      }

      if (subcommand === "echo") {
        if (preview.status.kind === "error") {
          ctx.ui.notify(preview.status.error.message, "error");
          return;
        }

        const choice = await ctx.ui.select(`Latest spec preview (${preview.prompt.length} chars)`, [
          "Show in transcript (collapsed)",
          "Send to agent",
          "Cancel",
        ]);
        if (choice === "Show in transcript (collapsed)") {
          pi.appendEntry(PREVIEW_ENTRY_TYPE, { content: preview.prompt });
          ctx.ui.notify("Latest spec preview added to the transcript.", "info");
          return;
        }
        if (choice === "Send to agent") {
          pi.sendUserMessage(preview.prompt);
          ctx.ui.notify("Latest spec preview sent to the agent.", "info");
        }
        return;
      }

      ctx.ui.notify(USAGE, "error");
    },
  });
}
