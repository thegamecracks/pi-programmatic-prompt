/** Stateless preview resolution shared by slash commands and the build tool. */
import { existsSync } from "node:fs";

import { promptSpecPath, resolvePromptSpec } from "./prompt-session.ts";
import type { PromptSnapshot } from "./prompt-snapshot.ts";

/** Prompt currently fixed on an extension runtime, or absent before resolution. */
export interface ActivePromptState {
  /** Whether the runtime has resolved its session prompt. */
  readonly resolved: boolean;
  /** The fixed session prompt, when resolved. */
  readonly prompt?: string;
}

/** Classification of one latest-spec resolution. */
export type PreviewStatus =
  | {
      /** The spec returned an authored prompt. */
      readonly kind: "authored";
      /** The preview prompt produced by the spec. */
      readonly prompt: string;
    }
  | {
      /** No prompt override is active; the base prompt passes through. */
      readonly kind: "no-override";
      /** Whether no spec file exists or the spec returned undefined or null. */
      readonly reason: "missing-spec" | "pass-through";
      /** The base prompt used when no override is active. */
      readonly prompt: string;
    }
  | {
      /** Spec evaluation failed and fell back to the base prompt. */
      readonly kind: "error";
      /** The resolution failure reported to the user or agent. */
      readonly error: Error;
      /** The fallback base prompt for the failed resolution. */
      readonly prompt: string;
    };

/** Comparison between a preview prompt and the active session prompt. */
export type PreviewSession =
  | {
      /** The runtime has not resolved its prompt yet. */
      readonly kind: "unresolved";
    }
  | {
      /** The preview equals the active session prompt. */
      readonly kind: "matches";
    }
  | {
      /** The preview differs from the active session prompt. */
      readonly kind: "differs";
    };

/** Structured result of previewing the latest prompt spec from disk. */
export interface PromptPreview {
  /** Absolute path to the resolved prompt spec file. */
  readonly specPath: string;
  /** Full preview prompt, falling back to the base prompt when needed. */
  readonly prompt: string;
  /** Resolution classification and associated values. */
  readonly status: PreviewStatus;
  /** Active-session comparison for the preview prompt. */
  readonly session: PreviewSession;
}

/** Inputs for a stateless preview of the latest prompt spec. */
export interface PreviewPromptInput {
  /** Snapshot used to resolve the spec from disk. */
  readonly snapshot: PromptSnapshot;
  /** Active session prompt state used for comparison. */
  readonly active: ActivePromptState;
}

/**
 * Resolve the latest spec from disk and compare it with the active session prompt.
 *
 * @param input Snapshot, spec location, and active session prompt state.
 * @returns The structured preview with status and session comparison.
 */
export async function previewPrompt(input: PreviewPromptInput): Promise<PromptPreview> {
  const { snapshot, active } = input;
  const specPath = promptSpecPath(snapshot.agentDir);
  const specExists = existsSync(specPath);
  const resolution = await resolvePromptSpec(snapshot);
  const prompt = resolution.prompt ?? snapshot.basePrompt;
  const status: PreviewStatus =
    resolution.error !== undefined
      ? { kind: "error", error: resolution.error, prompt }
      : resolution.prompt !== undefined
        ? { kind: "authored", prompt }
        : {
            kind: "no-override",
            reason: specExists ? "pass-through" : "missing-spec",
            prompt,
          };
  const session: PreviewSession =
    !active.resolved || active.prompt === undefined
      ? { kind: "unresolved" }
      : active.prompt === prompt
        ? { kind: "matches" }
        : { kind: "differs" };
  return { specPath, prompt, status, session };
}
