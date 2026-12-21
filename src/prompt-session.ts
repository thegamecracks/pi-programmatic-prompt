/** Resolves the `programmatic-prompt.ts` spec once per extension runtime and caches the result. */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import type { PromptSnapshot } from "./prompt-snapshot.ts";

/**
 * Result of resolving a prompt spec on the first turn of an extension runtime. An absent `prompt`
 * means Pi's base prompt passes through. `error` appears only on the first resolution, where it
 * means `prompt` is the frozen fallback base prompt.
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
   */
  resolveSessionPrompt(snapshot: PromptSnapshot): Promise<PromptResolution>;
}

/** Prompt spec filename resolved within the snapshot's `agentDir`. */
const PROMPT_SPEC_FILENAME = "programmatic-prompt.ts";

/** Build the conventional path to the prompt spec inside `agentDir`. */
function specPathFor(agentDir: string): string {
  return join(agentDir, PROMPT_SPEC_FILENAME);
}

/** Monotonic cache-busting suffix for dynamic spec imports. */
let importSequence = 0;

/** Normalize any thrown value into an `Error`. */
function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

/** Narrow `value` to a non-null, non-array object record. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Prefix a spec failure with its path unless the message already names it. */
function withSpecLocation(error: unknown, specPath: string): Error {
  const normalized = toError(error);
  if (normalized.message.includes(specPath)) return normalized;
  return new Error(`Prompt spec at ${specPath} failed: ${normalized.message}`, {
    cause: normalized,
  });
}

/** Import a spec with a unique query string so every call re-evaluates it. */
async function importSpec(specPath: string): Promise<unknown> {
  const url = new URL(pathToFileURL(specPath).href);
  // Bun caches dynamic imports by URL. A unique query string ensures each
  // extension runtime re-evaluates the spec file after `/reload`.
  importSequence += 1;
  url.searchParams.set("v", String(importSequence));
  return await import(url.href);
}

/**
 * A missing spec is inert (`{}`). A string return becomes the prompt, and `undefined` or `null`
 * passes through. Invalid exports or returns, or a thrown error, fall back to `snapshot.basePrompt`
 * with an error.
 */
async function resolveOnce(specPath: string, snapshot: PromptSnapshot): Promise<PromptResolution> {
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
 */
export function createPromptSession(): PromptSession {
  let cached: Promise<PromptResolution> | undefined;
  let errorDelivered = false;

  return {
    async resolveSessionPrompt(snapshot) {
      cached ??= resolveOnce(specPathFor(snapshot.agentDir), snapshot);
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
