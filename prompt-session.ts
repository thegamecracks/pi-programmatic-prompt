import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import type { PromptSnapshot } from "./prompt-snapshot.ts";

export type PromptSource = "spec" | "base" | "fallback";

export interface PromptResolution {
  readonly prompt: string;
  readonly source: PromptSource;
  readonly error?: Error;
}

export interface PromptSession {
  resolve(snapshot: PromptSnapshot): Promise<PromptResolution>;
}

const PROMPT_SPEC_FILENAME = "programmatic-prompt.ts";

function specPathFor(agentDir: string): string {
  return join(agentDir, PROMPT_SPEC_FILENAME);
}

let importSequence = 0;

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function withSpecLocation(error: unknown, specPath: string): Error {
  const normalized = toError(error);
  if (normalized.message.includes(specPath)) return normalized;
  return new Error(`Prompt spec at ${specPath} failed: ${normalized.message}`, {
    cause: normalized,
  });
}

async function importSpec(specPath: string): Promise<unknown> {
  const url = new URL(pathToFileURL(specPath).href);
  // Bun caches dynamic imports by URL. A unique query string ensures each
  // extension runtime re-evaluates the spec file after `/reload`.
  importSequence += 1;
  url.searchParams.set("v", String(importSequence));
  return await import(url.href);
}

async function resolveOnce(specPath: string, snapshot: PromptSnapshot): Promise<PromptResolution> {
  if (!existsSync(specPath)) {
    return { prompt: snapshot.basePrompt, source: "base" };
  }

  try {
    const imported = await importSpec(specPath);
    if (!isRecord(imported) || typeof imported["default"] !== "function") {
      throw new Error(`Prompt spec ${specPath} must default-export a function.`);
    }

    const spec = imported["default"] as (input: PromptSnapshot) => unknown;
    const result: unknown = await spec(snapshot);
    if (result === undefined || result === null) {
      return { prompt: snapshot.basePrompt, source: "base" };
    }
    if (typeof result !== "string") {
      throw new Error(
        `Prompt spec ${specPath} must return a string, undefined, or null; received ${typeof result}.`,
      );
    }
    return { prompt: result, source: "spec" };
  } catch (error) {
    return {
      prompt: snapshot.basePrompt,
      source: "fallback",
      error: withSpecLocation(error, specPath),
    };
  }
}

export function createPromptSession(): PromptSession {
  let cached: Promise<PromptResolution> | undefined;

  return {
    resolve(snapshot) {
      const specPath = specPathFor(snapshot.agentDir);
      cached ??= resolveOnce(specPath, snapshot);
      return cached;
    },
  };
}
