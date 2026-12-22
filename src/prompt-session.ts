/** Resolves the `programmatic-prompt.ts` spec once per extension runtime and caches the result. */
import { copyFileSync, existsSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import type { PromptSnapshot } from "./prompt-snapshot.ts";

/**
 * Result of one prompt spec evaluation. An absent `prompt` means Pi's base prompt passes through.
 * An `error` means `prompt` is the fallback base prompt; `PromptSession` delivers it only once per
 * runtime, while stateless previews return it on every evaluation.
 */
export type PromptResolution =
  | { readonly prompt?: string; readonly error?: undefined }
  | { readonly prompt: string; readonly error: Error };

/** Holds the per-extension-runtime prompt cache and once-only error delivery. */
export interface PromptSession {
  /**
   * Fix the session prompt from the first snapshot and return it on every later call; later
   * snapshots are ignored. A spec error is returned only on the first call, while later calls
   * return the fixed fallback prompt without the error.
   *
   * @param snapshot Prompt snapshot to resolve on the first call; ignored on later calls.
   * @returns The fixed prompt resolution for this extension runtime.
   */
  resolveSessionPrompt(snapshot: PromptSnapshot): Promise<PromptResolution>;
}

/** Prompt spec filename resolved within the snapshot's `agentDir`. */
const PROMPT_SPEC_FILENAME = "programmatic-prompt.ts";

/**
 * Build the conventional path to the prompt spec inside `agentDir`.
 *
 * @param agentDir Pi agent config directory containing `programmatic-prompt.ts`.
 * @returns Absolute or joined path to `<agentDir>/programmatic-prompt.ts`.
 */
export function promptSpecPath(agentDir: string): string {
  return join(agentDir, PROMPT_SPEC_FILENAME);
}

/** Monotonic cache-busting suffix for dynamic spec imports. */
let importSequence = 0;

/**
 * Normalize any thrown value into an `Error`.
 *
 * @param value Thrown value or result to coerce.
 * @returns The original `Error` or a new `Error` wrapping its string form.
 */
function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

/**
 * Narrow `value` to a non-null, non-array object record.
 *
 * @param value Value to inspect.
 * @returns True when `value` is a plain object record.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Prefix a spec failure with its path unless the message already names it.
 *
 * @param error Thrown value describing the spec failure.
 * @param specPath Path to the spec file that failed.
 * @returns An `Error` whose message includes `specPath`.
 */
function withSpecLocation(error: unknown, specPath: string): Error {
  const normalized = toError(error);
  if (normalized.message.includes(specPath)) return normalized;
  return new Error(`Prompt spec at ${specPath} failed: ${normalized.message}`, {
    cause: normalized,
  });
}

/**
 * Copy the spec to a unique sibling filename and import that copy, so every call re-evaluates it
 * even when a module loader caches transformed modules by file path (such as jiti in Pi's extension
 * loader) and ignores URL query strings. The sibling location preserves relative imports from the
 * spec.
 *
 * @param specPath Path to the prompt spec module to import.
 * @returns The imported module namespace.
 */
async function importSpec(specPath: string): Promise<unknown> {
  importSequence += 1;
  const tempPath = join(
    dirname(specPath),
    `.${basename(specPath)}.${process.pid}.${importSequence}.ts`,
  );
  copyFileSync(specPath, tempPath);
  try {
    return await import(pathToFileURL(tempPath).href);
  } finally {
    rmSync(tempPath, { force: true });
  }
}

/**
 * Resolve the latest prompt spec from disk without caching or delivering errors. A missing spec is
 * inert (`{}`). A string return becomes the prompt, and `undefined` or `null` passes through.
 * Invalid exports or returns, or a thrown error, fall back to `snapshot.basePrompt` with an error.
 *
 * @param snapshot Frozen prompt snapshot passed to the spec.
 * @returns The prompt resolution, including a fallback error when spec evaluation fails.
 */
export async function resolvePromptSpec(snapshot: PromptSnapshot): Promise<PromptResolution> {
  const specPath = promptSpecPath(snapshot.agentDir);
  if (!existsSync(specPath)) {
    return {};
  }

  try {
    const imported = await importSpec(specPath);
    if (!isRecord(imported) || typeof imported["default"] !== "function") {
      throw new Error(`Prompt spec ${specPath} must default-export a function.`);
    }

    const spec = imported["default"] as (input: PromptSnapshot) => unknown;
    const result: unknown = await spec(snapshot);
    if (result === undefined || result === null) {
      return {};
    }
    if (typeof result !== "string") {
      throw new Error(
        `Prompt spec ${specPath} must return a string, undefined, or null; received ${typeof result}.`,
      );
    }
    return { prompt: result };
  } catch (error) {
    return {
      prompt: snapshot.basePrompt,
      error: withSpecLocation(error, specPath),
    };
  }
}

/**
 * Create a session whose first `resolveSessionPrompt` call fixes the prompt for its runtime. Later
 * calls ignore their snapshots and return the cached resolution without repeating the error.
 *
 * @returns A new prompt session with its own runtime cache and error delivery state.
 */
export function createPromptSession(): PromptSession {
  let cached: Promise<PromptResolution> | undefined;
  let errorDelivered = false;

  return {
    async resolveSessionPrompt(snapshot) {
      cached ??= resolvePromptSpec(snapshot);
      const resolution = await cached;
      if (resolution.error === undefined) {
        return resolution;
      }
      if (errorDelivered) {
        return { prompt: resolution.prompt };
      }
      errorDelivered = true;
      return resolution;
    },
  };
}
